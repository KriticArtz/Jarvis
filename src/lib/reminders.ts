import { z } from "zod";
import type { DB } from "@/lib/data/db";
import { uuid } from "@/lib/validation/schemas";

/*
 * Reminders the user sets for themselves (public.reminders). They appear in
 * the app (Today, Notifications) on the days and at the times chosen.
 * Delivering them by text, email or push is not built yet, and the UI says so.
 */

export interface Reminder {
  id: string;
  title: string;
  remindAt: string; // "HH:MM"
  daysOfWeek: number[]; // ISO weekdays, 1 = Monday
  goalId: string | null;
  enabled: boolean;
}

export const reminderSchema = z.object({
  title: z.string().trim().min(1, "Name the reminder.").max(120, "Keep it under 120 characters."),
  remind_at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, "Choose a time."),
  days_of_week: z
    .array(z.coerce.number().int().min(1).max(7))
    .min(1, "Choose at least one day.")
    .transform((d) => [...new Set(d)].sort()),
  goal_id: z.preprocess((v) => (v === "" || v == null ? undefined : v), uuid.optional()),
});

export async function loadReminders(db: DB, userId: string): Promise<Reminder[]> {
  const { data, error } = await db
    .from("reminders")
    .select("id, title, remind_at, days_of_week, goal_id, enabled")
    .eq("user_id", userId)
    .order("remind_at");
  if (error) throw new Error("Failed to load reminders");
  return (data ?? []).map((r) => ({
    id: r.id as string,
    title: r.title as string,
    remindAt: String(r.remind_at).slice(0, 5),
    daysOfWeek: (r.days_of_week as number[]) ?? [],
    goalId: (r.goal_id as string | null) ?? null,
    enabled: r.enabled as boolean,
  }));
}

/** Enabled reminders that fall on an ISO weekday, earliest first. */
export function remindersOn(reminders: Reminder[], weekday: number): Reminder[] {
  return reminders.filter((r) => r.enabled && r.daysOfWeek.includes(weekday)).sort((a, b) => a.remindAt.localeCompare(b.remindAt));
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri". */
export function describeDays(days: number[]): string {
  const set = [...new Set(days)].sort().join(",");
  if (set === "1,2,3,4,5,6,7") return "Every day";
  if (set === "1,2,3,4,5") return "Weekdays";
  if (set === "6,7") return "Weekends";
  return [...new Set(days)].sort().map((d) => DAY_NAMES[d - 1]).join(", ");
}
