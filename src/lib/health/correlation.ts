/**
 * Habit correlations, computed only from the user's own synced days: how a
 * health metric differs on days they followed through (finished a task or
 * logged progress) versus days they didn't. Needs at least MIN_DAYS on each
 * side, otherwise it says nothing rather than guess.
 */
export const MIN_DAYS = 3;

export interface Correlation {
  metric: "sleep" | "steps";
  activeAvg: number;
  restAvg: number;
  activeDays: number;
  restDays: number;
}

type Day = { date: string; steps: number | null; sleepHours: number | null };

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function correlate(days: Day[], activeDates: Set<string>, metric: Correlation["metric"]): Correlation | null {
  const pick = (d: Day) => (metric === "sleep" ? d.sleepHours : d.steps);
  const withValue = days.filter((d) => pick(d) != null);
  const on = withValue.filter((d) => activeDates.has(d.date)).map((d) => pick(d) as number);
  const off = withValue.filter((d) => !activeDates.has(d.date)).map((d) => pick(d) as number);
  if (on.length < MIN_DAYS || off.length < MIN_DAYS) return null;
  return { metric, activeAvg: avg(on), restAvg: avg(off), activeDays: on.length, restDays: off.length };
}
