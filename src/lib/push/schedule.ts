import type { NotificationKind, NotificationPreferences, Task } from "@/lib/types/domain";
import { formatTime12, isoWeekday, localDate, localMinutesNow, timeToMinutes } from "@/lib/time";
import { inQuietHours, inWindow } from "@/lib/notifications/scheduler";
import { remindersOn, type Reminder } from "@/lib/reminders";

/** One push notification, before it goes to the user's devices. */
export interface PushMessage {
  kind: NotificationKind;
  title: string;
  body: string;
  /** Where a tap opens the app. */
  path: string;
  dedupeKey: string;
  relatedTaskId: string | null;
}

type TodayTask = Pick<Task, "id" | "title" | "scheduled_start" | "status" | "is_priority">;

/**
 * The day's one next step: the first pending priority task (earliest timed
 * first), else the first pending task, else null.
 */
export function nextStep(tasks: TodayTask[]): TodayTask | null {
  const pending = tasks.filter((t) => t.status === "pending");
  const order = (t: TodayTask) => (t.scheduled_start ? timeToMinutes(t.scheduled_start) : 24 * 60);
  const sorted = [...pending].sort((a, b) => Number(b.is_priority) - Number(a.is_priority) || order(a) - order(b));
  return sorted[0] ?? null;
}

export function nextStepMessage(step: TodayTask | null): Pick<PushMessage, "title" | "body"> {
  if (!step) return { title: "Today's next step", body: "Open Arovenna and choose the one step that moves your goal today." };
  const at = step.scheduled_start ? ` · ${formatTime12(step.scheduled_start)}` : "";
  return { title: "Today's next step", body: `${step.title}${at}` };
}

export function eveningPush(completed: number, planned: number): Pick<PushMessage, "title" | "body"> {
  if (planned === 0) return { title: "How did today go?", body: "Take a minute to look back, then set tomorrow's first step." };
  if (completed >= planned) return { title: "Every step done today", body: `You finished all ${planned}. Take a moment to enjoy it.` };
  return { title: "How did today go?", body: `You finished ${completed} of ${planned}. Check off the rest or move them to tomorrow.` };
}

/**
 * Pure rules for what to push to one user right now (the cron calls this
 * every `windowMinutes`; dedupe keys make overlapping runs safe):
 *
 *  - Today's next step at the morning check-in time
 *  - A nudge shortly before a timed priority task
 *  - The evening check-in
 *  - Their own reminders at the time and on the days they chose
 *
 * Check-ins and task nudges respect quiet hours and the toggles in Settings
 * (the same schedule texts and email use). Reminders the user set for a
 * time are sent at that time, even inside quiet hours: they asked for them.
 */
export function duePushes(input: {
  now: Date;
  windowMinutes: number;
  timeZone: string;
  prefs: Pick<
    NotificationPreferences,
    "morning_checkin_enabled" | "morning_checkin_time" | "evening_checkin_enabled" | "evening_checkin_time" | "task_reminders_enabled" | "quiet_hours_start" | "quiet_hours_end"
  > | null;
  todayTasks: TodayTask[];
  reminders: Reminder[];
}): PushMessage[] {
  const { now, windowMinutes, prefs } = input;
  const tz = input.timeZone || "UTC";
  const today = localDate(tz, now);
  const nowMin = localMinutesNow(tz, now);
  const out: PushMessage[] = [];
  const justPassed = (hhmm: string) => inWindow(timeToMinutes(hhmm), nowMin - windowMinutes, nowMin);

  for (const r of remindersOn(input.reminders, isoWeekday(today))) {
    if (!justPassed(r.remindAt)) continue;
    out.push({
      kind: "reminder",
      title: r.title,
      body: `Your reminder for ${formatTime12(r.remindAt)}.`,
      path: "/notifications",
      dedupeKey: `push:reminder:${r.id}:${today}`,
      relatedTaskId: null,
    });
  }

  if (!prefs || inQuietHours(nowMin, prefs.quiet_hours_start, prefs.quiet_hours_end)) return out;

  if (prefs.morning_checkin_enabled && justPassed(prefs.morning_checkin_time)) {
    const step = nextStep(input.todayTasks);
    out.push({ kind: "morning_checkin", ...nextStepMessage(step), path: "/dashboard", dedupeKey: `push:morning:${today}`, relatedTaskId: step?.id ?? null });
  }

  if (prefs.task_reminders_enabled) {
    for (const t of input.todayTasks) {
      if (t.status !== "pending" || !t.is_priority || !t.scheduled_start) continue;
      const start = timeToMinutes(t.scheduled_start);
      if (start > nowMin && start <= nowMin + windowMinutes) {
        out.push({
          kind: "task_reminder",
          title: `Up next at ${formatTime12(t.scheduled_start)}`,
          body: t.title,
          path: "/dashboard",
          dedupeKey: `push:task:${t.id}`,
          relatedTaskId: t.id,
        });
      }
    }
  }

  if (prefs.evening_checkin_enabled && justPassed(prefs.evening_checkin_time)) {
    const planned = input.todayTasks.filter((t) => t.status !== "skipped").length;
    const completed = input.todayTasks.filter((t) => t.status === "done").length;
    out.push({ kind: "evening_checkin", ...eveningPush(completed, planned), path: "/dashboard", dedupeKey: `push:evening:${today}`, relatedTaskId: null });
  }

  return out;
}
