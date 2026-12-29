import "server-only";
import type { DB } from "@/lib/data/db";
import { localDate } from "@/lib/time";
import type { NotificationPreferences, Task } from "@/lib/types/domain";
import { loadReminders } from "@/lib/reminders";
import { deliverPush } from "./deliver";
import { duePushes } from "./schedule";
import type { PushDevice } from "./send";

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
export async function runPushDispatch(admin: DB, now = new Date(), windowMinutes = 15): Promise<PushDispatchSummary> {
  const summary: PushDispatchSummary = { usersChecked: 0, due: 0, sent: 0, failed: 0, skipped: 0 };
  const { data: rows, error } = await admin.from("push_devices").select("id, user_id, kind, token, p256dh, auth_secret").limit(10_000);
  if (error) throw new Error(`push dispatch: ${error.message}`);
  if (!rows?.length) return summary;

  const byUser = new Map<string, PushDevice[]>();
  for (const r of rows) byUser.set(r.user_id as string, [...(byUser.get(r.user_id as string) ?? []), r as PushDevice]);
  const userIds = [...byUser.keys()];

  const [{ data: profiles }, { data: prefsRows }] = await Promise.all([
    admin.from("profiles").select("id, timezone").in("id", userIds),
    admin.from("notification_preferences").select("*").in("user_id", userIds),
  ]);
  const tzById = new Map((profiles ?? []).map((p) => [p.id as string, (p.timezone as string | null) || "UTC"]));
  const prefsById = new Map((prefsRows ?? []).map((p) => [p.user_id as string, p as NotificationPreferences]));

  for (const [userId, devices] of byUser) {
    const timeZone = tzById.get(userId);
    if (!timeZone) continue;
    summary.usersChecked++;
    const today = localDate(timeZone, now);
    const [{ data: tasks }, reminders] = await Promise.all([
      admin.from("tasks").select("id, title, scheduled_start, status, is_priority").eq("user_id", userId).eq("task_date", today),
      loadReminders(admin, userId).catch(() => []),
    ]);
    const due = duePushes({
      now,
      windowMinutes,
      timeZone,
      prefs: prefsById.get(userId) ?? null,
      todayTasks: (tasks ?? []).map((t) => ({ ...t, scheduled_start: t.scheduled_start ? String(t.scheduled_start).slice(0, 5) : null })) as Pick<
        Task,
        "id" | "title" | "scheduled_start" | "status" | "is_priority"
      >[],
      reminders,
    });
    for (const m of due) {
      summary.due++;
      const outcome = await deliverPush(admin, { userId, ...m }, devices);
      if (outcome.status === "sent") summary.sent++;
      else if (outcome.status === "failed") summary.failed++;
      else summary.skipped++;
    }
  }
  return summary;
}
