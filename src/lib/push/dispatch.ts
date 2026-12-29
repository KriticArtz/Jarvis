import "server-only";
import type { DB } from "@/lib/data/db";
import { localDate } from "@/lib/time";
import { PERSONA_COLUMNS, personaFrom, type PersonalizationSource } from "@/lib/personalization";
import type { NotificationPreferences, Task } from "@/lib/types/domain";
import { loadReminders } from "@/lib/reminders";
import { deliverPush } from "./deliver";
import { duePushes, nextStep } from "./schedule";
import type { PushDevice } from "./send";
import { writeCheckIn } from "./ai-copy";
import { errorInfo, logError } from "@/lib/observability/log";

/**
 * Plan limits, supplied by the caller (the billing gates): whether this person
 * may get another advisor check-in today, and whether an AI call is allowed.
 * Without them, everything is allowed. Person-set reminders are never gated.
 */
export interface PushGates {
  checkIn?: (userId: string) => Promise<boolean>;
  ai?: (userId: string) => Promise<boolean>;
}

const CONCURRENCY = 8;
const CHECK_INS = new Set(["morning_checkin", "evening_checkin", "task_reminder"]);

export interface PushDispatchSummary {
  usersChecked: number;
  due: number;
  sent: number;
  failed: number;
  skipped: number;
}

/**
 * Cron entry point (every 15 minutes): for each user with at least one push
 * device, send what is due right now in their own timezone.
 */
export async function runPushDispatch(admin: DB, now = new Date(), windowMinutes = 15, gates: PushGates = {}): Promise<PushDispatchSummary> {
  const summary: PushDispatchSummary = { usersChecked: 0, due: 0, sent: 0, failed: 0, skipped: 0 };
  const { data: rows, error } = await admin.from("push_devices").select("id, user_id, kind, token, p256dh, auth_secret").limit(10_000);
  if (error) throw new Error(`push dispatch: ${error.message}`);
  if (!rows?.length) return summary;

  const byUser = new Map<string, PushDevice[]>();
  for (const r of rows) byUser.set(r.user_id as string, [...(byUser.get(r.user_id as string) ?? []), r as PushDevice]);
  const userIds = [...byUser.keys()];

  const [{ data: profiles }, { data: prefsRows }] = await Promise.all([
    admin.from("profiles").select(`id, timezone, display_name, ${PERSONA_COLUMNS}`).in("id", userIds),
    admin.from("notification_preferences").select("*").in("user_id", userIds),
  ]);
  type ProfileRow = PersonalizationSource & { id: string; timezone: string | null; display_name: string | null };
  const profileById = new Map(((profiles ?? []) as unknown as ProfileRow[]).map((p) => [p.id, p]));
  const prefsById = new Map((prefsRows ?? []).map((p) => [p.user_id as string, p as NotificationPreferences]));

  // Users run in parallel (each may wait on an AI call), a few at a time.
  const queue = [...byUser.entries()];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [userId, devices] = next;
      try {
        await dispatchUser(userId, devices);
      } catch (err) {
        summary.failed++;
        logError("push", "dispatch for a user failed", errorInfo(err));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  return summary;

  async function dispatchUser(userId: string, devices: PushDevice[]) {
    const profile = profileById.get(userId);
    if (!profile) return;
    const timeZone = profile.timezone || "UTC";
    summary.usersChecked++;
    const today = localDate(timeZone, now);
    const [{ data: tasks }, reminders] = await Promise.all([
      admin.from("tasks").select("id, title, scheduled_start, status, is_priority").eq("user_id", userId).eq("task_date", today),
      loadReminders(admin, userId).catch(() => []),
    ]);
    const todayTasks = (tasks ?? []).map((t) => ({ ...t, scheduled_start: t.scheduled_start ? String(t.scheduled_start).slice(0, 5) : null })) as Pick<
      Task,
      "id" | "title" | "scheduled_start" | "status" | "is_priority"
    >[];
    const due = duePushes({ now, windowMinutes, timeZone, prefs: prefsById.get(userId) ?? null, todayTasks, reminders });
    for (const template of due) {
      summary.due++;
      if (CHECK_INS.has(template.kind) && gates.checkIn && !(await gates.checkIn(userId).catch(() => false))) {
        summary.skipped++;
        continue;
      }
      // Already sent by an overlapping run: don't spend an AI call on it.
      const { count: sentBefore } = await admin.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("dedupe_key", template.dedupeKey);
      if (sentBefore) {
        summary.skipped++;
        continue;
      }
      let m = template;
      // The advisor writes the morning and evening check-ins; the template is the fallback.
      if ((m.kind === "morning_checkin" || m.kind === "evening_checkin") && (!gates.ai || (await gates.ai(userId).catch(() => false)))) {
        const { data: goals } = await admin.from("goals").select("title").eq("user_id", userId).eq("status", "active").limit(3);
        const copy = await writeCheckIn(
          {
            kind: m.kind,
            persona: personaFrom(profile),
            name: profile.display_name,
            weekday: new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone }).format(now),
            nextStep: nextStep(todayTasks)?.title ?? null,
            planned: todayTasks.filter((t) => t.status !== "skipped").length,
            completed: todayTasks.filter((t) => t.status === "done").length,
            goals: (goals ?? []).map((g) => g.title as string),
          },
          userId,
        ).catch(() => null);
        if (copy) m = { ...m, ...copy };
      }
      const outcome = await deliverPush(admin, { userId, ...m }, devices);
      if (outcome.status === "sent") summary.sent++;
      else if (outcome.status === "failed") summary.failed++;
      else summary.skipped++;
    }
  }
}
