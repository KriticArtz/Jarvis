import type { DayHealth } from "@/lib/health/entries";
import type { MoneyContext } from "@/lib/money/ai-context";
import type { Climb } from "@/lib/progress/climb";
import type { GoalProgressSummary } from "@/lib/progress";
import { formatTime12 } from "@/lib/time";

/*
 * Home's four life areas: Life, Health, Finances, Progress. Each summary is
 * built only from the person's own data and says where its numbers came from;
 * with nothing to show, it says what would fill it (set up, connect, log)
 * instead of inventing anything.
 */

export type AreaKey = "life" | "health" | "finances" | "progress";

export interface AreaStat {
  label: string;
  value: string;
}

export interface AreaSummary {
  key: AreaKey;
  title: string;
  href: string;
  /** One plain sentence: where things stand. */
  headline: string;
  stats: AreaStat[];
  /** Where the numbers came from, e.g. "Synced from Apple Health". Null when there's nothing yet. */
  source: string | null;
  /** True when there's no data yet; the card then offers `cta`. */
  empty: boolean;
  cta: { label: string; href: string } | null;
}

export interface LifeInput {
  tasksPlanned: number;
  tasksDone: number;
  /** The next timed thing today, from the calendar or tasks. */
  next: { title: string; start: string | null; kind: "event" | "task" } | null;
  routinesToday: number;
  remindersToday: number;
  calendarConnected: boolean;
}

export function lifeArea(i: LifeInput): AreaSummary {
  const left = Math.max(0, i.tasksPlanned - i.tasksDone);
  const empty = i.tasksPlanned === 0 && !i.next && i.routinesToday === 0 && i.remindersToday === 0;
  const headline = empty
    ? "Nothing planned for today yet."
    : i.next
      ? `Next: ${i.next.title}${i.next.start ? ` at ${formatTime12(i.next.start)}` : ""}.`
      : left === 0 && i.tasksPlanned > 0
        ? "Everything planned for today is done."
        : `${left} ${left === 1 ? "thing" : "things"} left today.`;
  const stats: AreaStat[] = [{ label: "Tasks today", value: i.tasksPlanned ? `${i.tasksDone} of ${i.tasksPlanned}` : "None" }];
  if (i.routinesToday || i.remindersToday) stats.push({ label: "Routines", value: String(i.routinesToday + i.remindersToday) });
  return {
    key: "life",
    title: "Life",
    href: "/plan",
    headline,
    stats,
    source: i.calendarConnected ? "Your tasks, routines and calendar" : "Your tasks and routines",
    empty,
    cta: empty ? { label: "Plan your day", href: "/plan" } : i.calendarConnected ? null : { label: "Connect a calendar", href: "/settings#integrations" },
  };
}

export interface HealthInput {
  today: string;
  /** Recent days, oldest first (combineDays). */
  days: DayHealth[];
  syncedFrom: string[];
  /** Dates of synced workouts (they count as active days too). */
  workoutDates?: string[];
}

export function healthArea({ today, days, syncedFrom, workoutDates = [] }: HealthInput): AreaSummary {
  const lastSleep = [...days].reverse().find((d) => d.sleepHours) ?? null;
  const todayRow = days.find((d) => d.date === today) ?? null;
  const week = days.slice(-7);
  const worked = new Set(workoutDates);
  const activeDays = week.filter((d) => (d.activeMinutes ?? 0) > 0 || worked.has(d.date)).length;
  const has = worked.size > 0 || days.some((d) => d.sleepHours || d.steps || d.activeMinutes != null || d.energy != null);
  if (!has) {
    return {
      key: "health",
      title: "Health",
      href: "/health",
      headline: "No health data yet.",
      stats: [],
      source: null,
      empty: true,
      cta: { label: "Log sleep or activity", href: "/health#log" },
    };
  }
  const stats: AreaStat[] = [];
  if (lastSleep?.sleepHours) stats.push({ label: lastSleep.date === today ? "Sleep" : "Last sleep", value: `${lastSleep.sleepHours.value} h` });
  if (todayRow?.steps) stats.push({ label: "Steps", value: todayRow.steps.value.toLocaleString("en-US") });
  stats.push({ label: "Active days", value: String(activeDays) });
  const sleepLow = lastSleep?.sleepHours && lastSleep.date === today && lastSleep.sleepHours.value < 6.5;
  const headline = sleepLow
    ? "Short on sleep last night. Keep today realistic."
    : activeDays >= 3
      ? `Active ${activeDays} of the last 7 days.`
      : activeDays > 0
        ? `Active ${activeDays} ${activeDays === 1 ? "day" : "days"} this week so far.`
        : "No activity logged in the last week.";
  const manual = days.some((d) => d.sleepHours?.source === "manual" || d.steps?.source === "manual" || (d.activeMinutes ?? 0) > 0);
  const source = [syncedFrom.length ? `Synced from ${syncedFrom.join(" and ")}` : null, manual ? (syncedFrom.length ? "logged by you" : "Logged by you") : null].filter(Boolean).join(", ");
  return { key: "health", title: "Health", href: "/health", headline, stats: stats.slice(0, 3), source: source || null, empty: false, cta: null };
}

const usd = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;

export function financesArea(m: MoneyContext | null, opts: { banksAvailable: boolean }): AreaSummary {
  const connect = opts.banksAvailable ? { label: "Connect an account", href: "/money" } : { label: "Set a savings goal", href: "/money" };
  if (!m) {
    return {
      key: "finances",
      title: "Finances",
      href: "/money",
      headline: opts.banksAvailable ? "No accounts connected." : "Nothing set up yet.",
      stats: [],
      source: null,
      empty: true,
      cta: connect,
    };
  }
  const stats: AreaStat[] = [];
  const goal = m.goals[0];
  let headline: string;
  if (m.connectedInstitutions > 0) {
    stats.push({ label: "Spent this month", value: usd(m.thisMonth.spending) });
    if (m.budget) stats.push({ label: "Budget left", value: usd(m.budget.remaining) });
    headline = m.budget
      ? m.budget.remaining >= 0
        ? `${usd(m.budget.remaining)} left in this month's budget.`
        : `${usd(-m.budget.remaining)} over this month's budget.`
      : `${usd(m.thisMonth.spending)} spent so far this month.`;
  } else {
    headline = goal ? `${goal.name}: ${usd(goal.current)} of ${usd(goal.target)}.` : "Your plan is set. Connect an account to see spending.";
  }
  if (goal) stats.push({ label: goal.name, value: `${Math.round((goal.current / Math.max(1, goal.target)) * 100)}%` });
  return {
    key: "finances",
    title: "Finances",
    href: "/money",
    headline,
    stats: stats.slice(0, 3),
    source: m.connectedInstitutions > 0 ? `From ${m.connectedInstitutions} connected ${m.connectedInstitutions === 1 ? "institution" : "institutions"}` : "From what you entered",
    empty: false,
    cta: m.connectedInstitutions > 0 || !opts.banksAvailable ? null : connect,
  };
}

export interface ProgressInput {
  climb: Climb;
  goals: GoalProgressSummary[];
  weekDone: number;
  weekPlanned: number;
}

export function progressArea({ climb, goals, weekDone, weekPlanned }: ProgressInput): AreaSummary {
  const onPace = goals.filter((g) => g.pace === "on_track" || g.pace === "ahead" || g.pace === "done").length;
  const behind = goals.filter((g) => g.pace === "behind").length;
  const empty = goals.length === 0 && climb.activeDays === 0;
  const headline = empty
    ? "Your climb starts with your first goal."
    : behind
      ? `${behind} ${behind === 1 ? "goal needs" : "goals need"} attention this week.`
      : goals.length
        ? `${onPace === goals.length ? "Every goal is" : `${onPace} of ${goals.length} goals are`} on pace.`
        : `${climb.stageName}: ${climb.stageLine}`;
  const stats: AreaStat[] = [
    { label: "Stage", value: climb.stageName },
    { label: "This week", value: weekPlanned ? `${weekDone} of ${weekPlanned} done` : "Nothing yet" },
  ];
  if (climb.streak > 1) stats.push({ label: "Streak", value: `${climb.streak} days` });
  return {
    key: "progress",
    title: "Progress",
    href: "/progress",
    headline,
    stats,
    source: "Your goals, tasks and check-ins",
    empty,
    cta: empty ? { label: "Add a goal", href: "/goals?new=1" } : null,
  };
}
