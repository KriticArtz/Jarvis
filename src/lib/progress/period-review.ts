import { addDays, monthEnd, monthStart } from "@/lib/time";

/*
 * Monthly and annual reviews: the numbers for one finished (or current)
 * month or year, computed from the user's own records. The user's written
 * reflection is stored separately (public.period_reviews).
 */

export type ReviewPeriod = "month" | "year";

export interface PeriodBounds {
  period: ReviewPeriod;
  start: string;
  end: string;
  label: string;
  prevStart: string;
  /** null when the next period hasn't started yet. */
  nextStart: string | null;
  /** True while the period is still running (its end is after today). */
  current: boolean;
}

const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** The month or year containing `anchor` (YYYY-MM-DD), relative to today. */
export function periodBounds(period: ReviewPeriod, anchor: string, today: string): PeriodBounds {
  if (period === "year") {
    const y = Number(anchor.slice(0, 4));
    const start = `${y}-01-01`;
    const end = `${y}-12-31`;
    const nextStart = `${y + 1}-01-01`;
    return { period, start, end, label: String(y), prevStart: `${y - 1}-01-01`, nextStart: nextStart <= today ? nextStart : null, current: end >= today };
  }
  const start = monthStart(anchor);
  const end = monthEnd(anchor);
  const nextStart = addDays(end, 1);
  return {
    period,
    start,
    end,
    label: MONTH.format(new Date(`${start}T00:00:00Z`)),
    prevStart: monthStart(addDays(start, -1)),
    nextStart: nextStart <= today ? nextStart : null,
    current: end >= today,
  };
}

/** Read a `?start=` value safely: a real date, not in the future, else today. */
export function parseAnchor(value: unknown, today: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return today;
  return value > today ? today : value < "2000-01-01" ? today : value;
}

interface TaskLike {
  task_date: string;
  status: string;
}
interface GoalLike {
  id: string;
  title: string;
  status: string;
  completed_at: string | null;
}
interface EntryLike {
  goal_id: string;
  logged_for: string;
}

export interface PeriodSummary {
  days: number;
  activeDays: number;
  consistency: number | null;
  planned: number;
  done: number;
  followThrough: number | null;
  goalsCompleted: { id: string; title: string }[];
  /** Goals logged in the period, most-logged first. */
  mostLogged: { id: string; title: string; logs: number }[];
  longestStreak: number;
  /** Active days per month (year review) or per ISO week (month review). */
  buckets: { key: string; activeDays: number; days: number }[];
}

export function summarizePeriod(input: {
  bounds: PeriodBounds;
  today: string;
  tasks: TaskLike[];
  activeDates: Iterable<string>;
  goals: GoalLike[];
  entries: EntryLike[];
}): PeriodSummary {
  const { bounds, today } = input;
  const last = bounds.end < today ? bounds.end : today;
  const inRange = (d: string) => d >= bounds.start && d <= last;
  const days: string[] = [];
  for (let d = bounds.start; d <= last; d = addDays(d, 1)) days.push(d);
  const active = new Set([...input.activeDates].filter(inRange));

  const planned = input.tasks.filter((t) => inRange(t.task_date) && t.status !== "skipped");
  const done = planned.filter((t) => t.status === "done").length;

  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = active.has(d) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }

  const counts = new Map<string, number>();
  for (const e of input.entries) if (inRange(e.logged_for)) counts.set(e.goal_id, (counts.get(e.goal_id) ?? 0) + 1);
  const titles = new Map(input.goals.map((g) => [g.id, g.title]));
  const mostLogged = [...counts.entries()]
    .filter(([id]) => titles.has(id))
    .map(([id, logs]) => ({ id, title: titles.get(id) as string, logs }))
    .sort((a, b) => b.logs - a.logs)
    .slice(0, 5);

  const bucketKey = (d: string) => (bounds.period === "year" ? d.slice(0, 7) : weekOf(d));
  const buckets = new Map<string, { key: string; activeDays: number; days: number }>();
  for (const d of days) {
    const k = bucketKey(d);
    const b = buckets.get(k) ?? { key: k, activeDays: 0, days: 0 };
    b.days += 1;
    if (active.has(d)) b.activeDays += 1;
    buckets.set(k, b);
  }

  return {
    days: days.length,
    activeDays: active.size,
    consistency: days.length ? active.size / days.length : null,
    planned: planned.length,
    done,
    followThrough: planned.length ? done / planned.length : null,
    goalsCompleted: input.goals
      .filter((g) => g.status === "completed" && g.completed_at && inRange(g.completed_at.slice(0, 10)))
      .map((g) => ({ id: g.id, title: g.title })),
    mostLogged,
    longestStreak: longest,
    buckets: [...buckets.values()],
  };
}

function weekOf(d: string): string {
  const day = new Date(`${d}T00:00:00Z`).getUTCDay();
  return addDays(d, 1 - (day === 0 ? 7 : day));
}
