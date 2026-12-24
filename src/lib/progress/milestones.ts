import type { Goal } from "@/lib/types/domain";
import { addDays, daysBetweenInclusive } from "@/lib/time";
import { formatAmount, periodWindow, PERIOD_LABEL } from "./index";

/**
 * Milestones derived from a goal's own target and its logged progress, so
 * nothing is stored or invented. One-time goals with a numeric target get
 * quarter marks; recurring goals get their last few periods (hit or not).
 */
export interface Milestone {
  label: string;
  reached: boolean;
  /** The period this milestone covers is still under way. */
  current?: boolean;
}

interface Entry {
  goal_id: string;
  amount: number | string;
  logged_for: string;
}

export function goalMilestones(goal: Goal, entries: Entry[], today: string, periods = 6): Milestone[] {
  const own = entries.filter((e) => e.goal_id === goal.id);
  const target = goal.target_value != null ? Number(goal.target_value) : null;
  if (!target || target <= 0) return [];

  if (goal.goal_type === "one_time") {
    const total = own.reduce((s, e) => s + Number(e.amount), 0);
    return [0.25, 0.5, 0.75, 1].map((q) => ({
      label: q === 1 ? `Reach ${formatAmount(target, goal.target_unit)}` : `${q * 100}% · ${formatAmount(Math.round(target * q * 100) / 100, goal.target_unit)}`,
      reached: total >= target * q || goal.status === "completed",
    }));
  }

  if (!goal.period) return [];
  const out: Milestone[] = [];
  let anchor = today;
  for (let i = 0; i < periods; i++) {
    const w = periodWindow(goal.period, anchor);
    if (w.end < goal.created_at.slice(0, 10)) break;
    const sum = own.filter((e) => e.logged_for >= w.start && e.logged_for <= w.end).reduce((s, e) => s + Number(e.amount), 0);
    const label = i === 0 ? PERIOD_LABEL[goal.period].replace(/^./, (c) => c.toUpperCase()) : w.start === w.end ? w.start : `${w.start} – ${w.end}`;
    out.push({ label, reached: sum >= target, current: i === 0 });
    anchor = addDays(w.start, -1);
  }
  return out.reverse();
}

/** Days left until a one-time goal's due date (negative when overdue), or null. */
export function daysLeft(goal: Pick<Goal, "due_date">, today: string): number | null {
  if (!goal.due_date) return null;
  if (goal.due_date < today) return -(daysBetweenInclusive(goal.due_date, today) - 1);
  return daysBetweenInclusive(today, goal.due_date) - 1;
}
