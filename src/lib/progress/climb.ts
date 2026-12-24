import type { DB } from "@/lib/data/db";
import { addDays, weekStart } from "@/lib/time";

/**
 * The climb: Arovenna's mountain, driven only by what the user has actually
 * done. A day "counts" when at least one task was completed or progress was
 * logged toward a goal on it. Nothing else moves the mountain — not signing
 * up, not finishing onboarding, not opening the app.
 *
 *   Basecamp            fewer than 4 active days in the last 28
 *   Building Momentum   4–10 active days
 *   The Ascent          11–19 active days
 *   The Summit          20 or more active days
 */
export const CLIMB_WINDOW_DAYS = 28;
/** How far back the streak is counted. */
export const STREAK_LOOKBACK_DAYS = 120;

export const STAGES = [
  { key: "basecamp", name: "Basecamp", min: 0, line: "Every climb starts here. One finished task lights the trail." },
  { key: "momentum", name: "Building Momentum", min: 4, line: "You're showing up. Keep the rhythm going." },
  { key: "ascent", name: "The Ascent", min: 11, line: "Consistency is carrying you upward." },
  { key: "summit", name: "The Summit", min: 20, line: "You're living in alignment. Hold the line." },
] as const;

export type StageKey = (typeof STAGES)[number]["key"];

export interface Climb {
  /** 0..3, index into STAGES. */
  stage: number;
  stageKey: StageKey;
  stageName: string;
  stageLine: string;
  /** Distinct days with real activity in the last CLIMB_WINDOW_DAYS days (including today). */
  activeDays: number;
  /** Position on the whole mountain, 0..1 (Summit threshold = 1). */
  altitude: number;
  /** Active days still needed to reach the next stage; null at the summit. */
  toNext: number | null;
  nextName: string | null;
  /**
   * Active days in the current run, ending today (or yesterday, if today has
   * nothing yet). One missed day per week (Monday to Sunday) is a rest day
   * and doesn't break the run; it isn't counted as active either.
   */
  streak: number;
  /** Rest days the current streak used, newest first. */
  restDays: string[];
  /** True when today already has activity. */
  activeToday: boolean;
}

/** Pure: compute the climb from the set of dates (YYYY-MM-DD, user-local) that had activity. */
export function computeClimb(activeDates: Iterable<string>, today: string): Climb {
  const dates = new Set(activeDates);
  const windowStart = addDays(today, -(CLIMB_WINDOW_DAYS - 1));
  let activeDays = 0;
  for (const d of dates) if (d >= windowStart && d <= today) activeDays++;

  let stage = 0;
  STAGES.forEach((s, i) => {
    if (activeDays >= s.min) stage = i;
  });
  const next = STAGES[stage + 1] ?? null;

  const activeToday = dates.has(today);
  let streak = 0;
  let oldestActive: string | null = null;
  const restDays: string[] = [];
  const restWeeks = new Set<string>();
  let cursor = activeToday ? today : addDays(today, -1);
  for (let i = 0; i < STREAK_LOOKBACK_DAYS; i++, cursor = addDays(cursor, -1)) {
    if (dates.has(cursor)) {
      streak++;
      oldestActive = cursor;
      continue;
    }
    const week = weekStart(cursor);
    if (restWeeks.has(week)) break;
    restWeeks.add(week);
    restDays.push(cursor);
  }
  // A rest day only counts between active days.
  const rests = oldestActive ? restDays.filter((d) => d > oldestActive!) : [];

  const s = STAGES[stage];
  return {
    stage,
    stageKey: s.key,
    stageName: s.name,
    stageLine: s.line,
    activeDays,
    altitude: Math.min(1, activeDays / STAGES[STAGES.length - 1].min),
    toNext: next ? next.min - activeDays : null,
    nextName: next ? next.name : null,
    streak,
    restDays: rests,
    activeToday,
  };
}

/**
 * Dates (user-local) with a completed task or a progress entry since `since`.
 * Tasks are dated by their task_date (the day they belonged to); progress by
 * logged_for. Only two narrow columns are read.
 */
export async function loadActiveDates(db: DB, userId: string, since: string): Promise<string[]> {
  const [tasks, progress] = await Promise.all([
    db.from("tasks").select("task_date").eq("user_id", userId).eq("status", "done").gte("task_date", since),
    db.from("goal_progress").select("logged_for").eq("user_id", userId).gte("logged_for", since),
  ]);
  const out = new Set<string>();
  for (const r of (tasks.data ?? []) as { task_date: string }[]) out.add(r.task_date);
  for (const r of (progress.data ?? []) as { logged_for: string }[]) out.add(r.logged_for);
  return [...out];
}

export async function loadClimb(db: DB, userId: string, today: string): Promise<Climb> {
  const dates = await loadActiveDates(db, userId, addDays(today, -STREAK_LOOKBACK_DAYS));
  return computeClimb(dates, today);
}
