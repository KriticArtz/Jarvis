import "server-only";
import { personaFrom } from "@/lib/personalization";
import type { DB } from "@/lib/data/db";
import {
  getCheckIns,
  getCommitments,
  getGoals,
  getMemories,
  getProfile,
  getProgressSince,
  getTasksBetween,
  getLatestPlan,
} from "@/lib/data/queries";
import { busyBlocks, dayBounds, freeWindows, totalMinutes } from "@/lib/planning/availability";
import { describeTarget, summarizeGoalProgress } from "@/lib/progress";
import { addDays, isoWeekday, localDate, localMinutesNow, minutesToTime, monthStart, weekStart, zonedTimeToUtc } from "@/lib/time";
import type { Goal, Profile, Task } from "@/lib/types/domain";
import type { AssistantContext } from "./context-types";
import { loadMoneyBase } from "@/lib/money/data";
import { buildMoneyContext, type MoneyContext } from "@/lib/money/ai-context";
import { loadCalendar } from "@/lib/integrations/calendar/context";
import { busyEventsForDay } from "@/lib/integrations/calendar/local";
import { getConnections, PROVIDER_LABEL } from "@/lib/integrations/connections";

const WEEKDAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface LoadedUserData {
  profile: Profile;
  today: string;
  goals: Goal[];
  todayTasks: Task[];
  context: AssistantContext;
}

/**
 * Build the assistant's structured context for a user from the database.
 * Works with either a user-session client or the service-role client (all
 * queries are explicitly scoped to `userId`).
 */
export async function loadAssistantContext(
  db: DB,
  userId: string,
  opts: { excludeConversationId?: string; now?: Date; includeChangesToday?: boolean; includeMoney?: boolean } = {},
): Promise<LoadedUserData> {
  const profile = await getProfile(db, userId);
  if (!profile) throw new Error("Profile not found");
  const now = opts.now ?? new Date();
  const tz = profile.timezone || "UTC";
  const today = localDate(tz, now);
  const weekAgo = addDays(today, -6);
  const progressSince = [monthStart(today), weekStart(today), weekAgo].sort()[0];

  const [goals, commitments, recentTasks, progress, checkIns, memories, plan, review, convs, calendar, connections, healthLogged] = await Promise.all([
    getGoals(db, userId, ["active"]),
    getCommitments(db, userId),
    getTasksBetween(db, userId, weekAgo, today),
    getProgressSince(db, userId, progressSince),
    getCheckIns(db, userId, today),
    getMemories(db, userId, 20),
    getLatestPlan(db, userId, today),
    db
      .from("weekly_reviews")
      .select("week_start, summary")
      .eq("user_id", userId)
      .order("week_start", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("conversations")
      .select("id, summary, updated_at")
      .eq("user_id", userId)
      .not("summary", "is", null)
      .order("updated_at", { ascending: false })
      .limit(4),
    loadCalendar(db, userId, { tz, from: today, days: 3 }),
    getConnections(db, userId),
    db.from("health_entries").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("entry_date", addDays(today, -14)),
  ]);
  const [changesToday, money] = await Promise.all([
    opts.includeChangesToday ? loadChangesToday(db, userId, today, tz) : Promise.resolve(undefined),
    opts.includeMoney ? loadMoneyContext(db, userId, today) : Promise.resolve(undefined),
  ]);
  const fitnessSources: string[] = connections.filter((c) => c.kind === "fitness" && c.status === "connected").map((c) => PROVIDER_LABEL[c.provider]);
  // Sleep, activity and recovery the user logged by hand count as a source too (fetched on demand, like synced data).
  if ((healthLogged.count ?? 0) > 0) fitnessSources.push("entries the user logged by hand");

  const todayTasks = recentTasks.filter((t) => t.task_date === today);
  const weekday = isoWeekday(today);
  const goalTitle = new Map(goals.map((g) => [g.id, g.title]));

  const busy = busyBlocks(today, profile, commitments, todayTasks.filter((t) => t.status === "pending"), busyEventsForDay(calendar?.days[0]));
  const bounds = dayBounds(profile, null, localMinutesNow(tz, now));
  const windows = bounds ? freeWindows(bounds.start, bounds.end, busy) : null;

  const pastTasks = recentTasks.filter((t) => t.task_date < today);

  const context: AssistantContext = {
    now: { date: today, time: minutesToTime(localMinutesNow(tz, now)), weekday: WEEKDAY_NAMES[weekday], timezone: tz },
    user: { name: profile.display_name },
    assistant: personaFrom(profile),
    schedule: {
      wake: profile.wake_time,
      sleep: profile.sleep_time,
      work:
        profile.work_start && profile.work_end
          ? { label: profile.work_label, start: profile.work_start, end: profile.work_end, days: profile.work_days }
          : null,
      commitmentsToday: commitments
        .filter((c) => c.days_of_week.includes(weekday))
        .map((c) => ({ title: c.title, start: c.start_time, end: c.end_time })),
      otherCommitments: commitments
        .filter((c) => !c.days_of_week.includes(weekday))
        .map((c) => ({ title: c.title, start: c.start_time, end: c.end_time, days: c.days_of_week })),
      freeWindowsToday: windows ? windows.map((w) => ({ start: minutesToTime(w.start), end: minutesToTime(w.end) })) : null,
      freeMinutesRemainingToday: windows ? totalMinutes(windows) : null,
    },
    goals: goals.map((g) => {
      const s = summarizeGoalProgress(g, progress, today);
      return {
        id: g.id,
        title: g.title,
        category: g.category,
        type: g.goal_type,
        target: describeTarget(g),
        priority: g.priority,
        rank: g.rank,
        progress: s.label,
        pace: s.pace,
        description: g.description,
        dueDate: g.due_date,
      };
    }),
    today: {
      tasks: todayTasks.map((t) => ({
        id: t.id,
        title: t.title,
        start: t.scheduled_start ? t.scheduled_start.slice(0, 5) : null,
        durationMinutes: t.duration_minutes,
        status: t.status,
        isPriority: t.is_priority,
        goal: t.goal_id ? (goalTitle.get(t.goal_id) ?? null) : null,
      })),
      planAccepted: plan?.status === "accepted",
      checkIns: checkIns.filter((c) => c.check_in_date === today).map((c) => ({ kind: c.kind, rating: c.rating, content: c.content })),
    },
    recent: {
      last7Days: {
        planned: pastTasks.length,
        completed: pastTasks.filter((t) => t.status === "done").length,
        missed: pastTasks.filter((t) => t.status === "pending").length,
      },
      lastWeeklyReview: review.data?.summary ? `Week of ${review.data.week_start}: ${String(review.data.summary).slice(0, 600)}` : null,
    },
    memories: memories.map((m) => ({ id: m.id, content: m.content })),
    calendar,
    fitness: fitnessSources.length ? { sources: fitnessSources } : null,
    otherConversationSummaries: (convs.data ?? [])
      .filter((c) => c.id !== opts.excludeConversationId && c.summary)
      .slice(0, 3)
      .map((c) => String(c.summary).slice(0, 400)),
    ...(changesToday ? { changesToday } : {}),
    ...(money ? { money } : {}),
  };

  return { profile, today, goals, todayTasks, context };
}

export const CHANGES_TODAY_LIMIT = 6;

/** Today's assistant changes (done or declined), newest first, one short line each. */
async function loadChangesToday(db: DB, userId: string, today: string, tz: string): Promise<NonNullable<AssistantContext["changesToday"]>> {
  const { data } = await db
    .from("assistant_actions")
    .select("summary, status, created_at, resolved_at")
    .eq("user_id", userId)
    .in("status", ["succeeded", "cancelled"])
    .gte("created_at", zonedTimeToUtc(today, "00:00", tz).toISOString())
    .order("created_at", { ascending: false })
    .limit(CHANGES_TODAY_LIMIT);
  return (data ?? [])
    .filter((a) => a.summary)
    .map((a) => {
      const at = new Date(String(a.resolved_at ?? a.created_at));
      return {
        time: minutesToTime(localMinutesNow(tz, at)),
        summary: String(a.summary).split("\n")[0].slice(0, 160),
        status: a.status === "succeeded" ? ("done" as const) : ("declined" as const),
      };
    });
}

/** The read-only money summary (null when the user hasn't set anything up). Last ~4 months of transactions at most. */
async function loadMoneyContext(db: DB, userId: string, today: string): Promise<MoneyContext | null> {
  try {
    const base = await loadMoneyBase(db, userId, { since: addDays(`${today.slice(0, 7)}-01`, -124) });
    return buildMoneyContext(base, today);
  } catch {
    return null; // money context is a bonus; never break the conversation over it
  }
}
