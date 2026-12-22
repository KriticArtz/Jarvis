import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { requireOnboardedUser } from "@/lib/auth";
import { getAssistantActivity, getCheckIns, getCommitments, getGoals, getLatestPlan, getNotificationPreferences, getProgressSince, getTasksBetween, getTasksForDate } from "@/lib/data/queries";
import { canReceiveSms } from "@/lib/notifications/scheduler";
import { requirePhoneVerification } from "@/lib/env";
import { isAIConfigured } from "@/lib/ai/client";
import { summarizeGoalProgress } from "@/lib/progress";
import { resolvePersonalization } from "@/lib/personalization";
import { buildTimeline, interpretDay, recommendations, sleepSignal, type DayEvent, type DayTask } from "@/lib/dashboard/day";
import { addDays, dayPart, formatLongDate, isoWeekday, localDate, localMinutesNow, monthStart, weekStart } from "@/lib/time";
import { comingUp, dayWindow, weekRhythm, weekSoFar } from "@/lib/dashboard/overview";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadCalendar } from "@/lib/integrations/calendar/context";
import { syncIfStale } from "@/lib/integrations/calendar/sync";
import { calendarWriteState } from "@/lib/integrations/calendar/mutations";
import { loadFitnessSummary } from "@/lib/integrations/fitness/store";
import { AddTaskForm } from "@/components/dashboard/add-task-form";
import { DayView } from "@/components/today/day-view";
import { PlanSheetProvider } from "@/components/today/plan-sheet";
import { PlanButton, RecommendationCard } from "@/components/today/recommendation";
import { CheckInPrompt } from "@/components/today/check-in-prompt";
import { DayStrip, type DayMark } from "@/components/today/day-graphic";
import { AccountabilityStatus, CalendarStatus, ComingUp, GoalRings, PanelHeader, WeekRhythm, panelClass, widePanelClass } from "@/components/today/overview";
import { loadClimb } from "@/lib/progress/climb";
import { getConnections } from "@/lib/integrations/connections";
import { loadReminders, remindersOn } from "@/lib/reminders";
import { autoProgressAmount } from "@/lib/progress";
import { ClimbPanel, StreakChip } from "@/components/brand/climb";
import { ProgressRing } from "@/components/ui/progress-bar";
import { TodaysFocus, TodaysHabits, TodaysReminders, type FocusTask, type HabitItem } from "@/components/today/focus";
import { SetupChecklist, type SetupItem } from "@/components/today/setup-checklist";
import { QuickActions } from "@/components/today/quick-actions";
import { cn } from "@/lib/cn";
import { ArrowUpRight } from "lucide-react";
import { Presence } from "@/components/ui/presence";

export const metadata: Metadata = { title: "Today" };

/** Goals shown in "Momentum" — only ones with real progress to show. */
const MOMENTUM_MAX = 3;
/** Days after today that "Coming up" looks ahead. */
const AHEAD_DAYS = 3;

/**
 * Today: the greeting and one honest line about the day, what to do next,
 * the day itself, and how the week and goals are going. Everything comes from
 * the user's own data (tasks, calendar, routines, goal progress); nothing is
 * invented, and every panel has a plain empty state.
 */
export default async function DashboardPage() {
  const { supabase, userId, profile, isDemo } = await requireOnboardedUser();
  const { assistantName } = resolvePersonalization(profile);
  const tz = profile.timezone || "UTC";
  const today = localDate(tz);
  const part = dayPart(tz);
  const nowMinutes = localMinutesNow(tz);

  const monday = weekStart(today);
  const rangeEnd = [addDays(monday, 6), addDays(today, AHEAD_DAYS)].sort()[1];
  const [tasks, goals, progress, checkIns, plan, prefs, activity, calendar, accepted, calendarState, fitness, rangeTasks, routines, climb, connections, reminders] = await Promise.all([
    getTasksForDate(supabase, userId, today),
    getGoals(supabase, userId, ["active"]),
    getProgressSince(supabase, userId, [monthStart(today), weekStart(today), addDays(today, -1)].sort()[0]),
    getCheckIns(supabase, userId, today),
    getLatestPlan(supabase, userId, today),
    getNotificationPreferences(supabase, userId),
    getAssistantActivity(supabase, userId),
    loadCalendar(supabase, userId, { tz, from: today, days: 1 + AHEAD_DAYS }),
    supabase.from("daily_plans").select("id").eq("user_id", userId).eq("plan_date", today).eq("status", "accepted").limit(1),
    isDemo ? Promise.resolve("not_connected" as const) : calendarWriteState(supabase, userId),
    loadFitnessSummary(supabase, userId, { tz, today, days: 8 }).catch(() => null),
    getTasksBetween(supabase, userId, monday, rangeEnd),
    getCommitments(supabase, userId),
    loadClimb(supabase, userId, today),
    getConnections(supabase, userId),
    loadReminders(supabase, userId).catch(() => []),
  ]);

  // Keep a connected calendar fresh without making the page wait on Google.
  if (!isDemo) {
    after(async () => {
      const admin = createAdminClient();
      if (admin) await syncIfStale(admin, userId, 60).catch(() => {});
    });
  }

  const goalTitle = new Map(goals.map((g) => [g.id, g.title]));
  const dayTasks: DayTask[] = tasks.map((t) => ({
    id: t.id,
    title: t.title,
    start: t.scheduled_start ? t.scheduled_start.slice(0, 5) : null,
    durationMinutes: t.duration_minutes,
    status: t.status,
    isPriority: t.is_priority,
    goalTitle: t.goal_id ? (goalTitle.get(t.goal_id) ?? null) : null,
    sortOrder: t.sort_order,
  }));
  const dayEvents: DayEvent[] = (calendar?.days[0]?.events ?? []).map((e) => ({
    id: e.id,
    title: e.title,
    start: e.start,
    end: e.end,
    allDay: e.allDay,
    busy: e.busy,
    tentative: e.tentative,
    location: e.location,
  }));
  const timeline = buildTimeline({ tasks: dayTasks, events: dayEvents, nowMinutes });
  const summaries = new Map(goals.map((g) => [g.id, summarizeGoalProgress(g, progress, today)]));
  const intention = checkIns.find((c) => c.kind === "morning" && c.check_in_date === today)?.content ?? null;

  const line = interpretDay({ timeline, nowMinutes, dayPart: part, sleep: fitness ? sleepSignal(fitness.days, today) : null });
  const candidates = recommendations({
    assistantName,
    timeline,
    nowMinutes,
    intention,
    pendingConfirmations: activity.pending,
    goals,
    summaries,
  });

  const firstName = profile.display_name?.trim().split(/\s+/)[0];
  const greeting = { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" }[part];
  // The morning question only once there's a day to aim (an empty day already asks it, above).
  const hasDay = dayTasks.length > 0 || dayEvents.length > 0;
  const checkInKind =
    part === "morning" && !intention && hasDay ? "morning" : part === "evening" && !checkIns.some((c) => c.kind === "evening" && c.check_in_date === today) ? "evening" : null;
  const momentum = [...goals]
    .sort((a, b) => a.rank - b.rank)
    .map((g) => ({ goal: g, s: summaries.get(g.id)! }))
    .filter(({ s }) => s.ratio != null)
    .slice(0, MOMENTUM_MAX);

  const marks: DayMark[] = timeline.entries.map((e) => ({
    key: e.key,
    kind: e.kind,
    title: e.title,
    start: e.start,
    end: e.end,
    done: e.kind === "task" && e.task.status === "done",
    priority: e.kind === "task" && e.task.isPriority,
  }));
  const span = dayWindow({ wake: profile.wake_time, sleep: profile.sleep_time, entries: timeline.entries });
  const week = weekRhythm(rangeTasks, monday, today);
  const ahead = comingUp({
    today,
    days: AHEAD_DAYS,
    events: (calendar?.days.slice(1) ?? []).flatMap((d) => d.events.map((e) => ({ id: e.id, date: d.date, title: e.title, start: e.start, allDay: e.allDay }))),
    tasks: rangeTasks,
    routines,
    limit: 6,
  });
  // Today's progress: tasks finished out of tasks still meant for today (skipped ones don't count against you).
  const counted = dayTasks.filter((t) => t.status !== "skipped");
  const doneToday = counted.filter((t) => t.status === "done").length;
  const dayRatio = counted.length ? doneToday / counted.length : null;
  const focus: FocusTask[] = [...dayTasks]
    .filter((t) => t.status !== "skipped")
    .sort((a, b) => Number(b.isPriority) - Number(a.isPriority) || Number(a.status === "done") - Number(b.status === "done") || (a.start ?? "99").localeCompare(b.start ?? "99") || a.sortOrder - b.sortOrder)
    .map((t) => ({ id: t.id, title: t.title, status: t.status, start: t.start, isPriority: t.isPriority, goalTitle: t.goalTitle }));
  const habits: HabitItem[] = [...goals]
    .filter((g) => g.goal_type === "recurring")
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 4)
    .map((g) => {
      const s = summaries.get(g.id)!;
      return { id: g.id, title: g.title, label: s.label, ratio: s.ratio, pace: s.pace, quickLog: autoProgressAmount(g, null) === 1 };
    });
  const connected = (p: string) => connections.some((c) => c.provider === p);
  const setup: SetupItem[] = [
    { key: "rhythm", title: "Your daily rhythm", body: "Wake, sleep and work hours, so plans fit real life.", href: "/settings#schedule", done: Boolean(profile.wake_time && profile.sleep_time) },
    { key: "goals", title: "Another goal or habit", body: "Arovenna works best with two or three.", href: "/goals?new=1", done: goals.length >= 2 },
    { key: "calendar", title: "Connect your calendar", body: "Plan around what's already booked.", href: "/settings#integrations", done: connected("google_calendar") },
    { key: "health", title: "Health data", body: "Steps, sleep and workouts from your phone.", href: "/health", done: connected("apple_health") || connected("health_connect") },
    { key: "checkins", title: "Check-ins", body: `Let ${assistantName} reach you by text or email.`, href: "/settings#email-checkins", done: Boolean(prefs?.email_enabled) || canReceiveSms(profile, prefs, { requireVerified: false }) },
    { key: "advisor", title: "Meet your Advisor", body: "Give it a name and a voice that suits you.", href: "/settings#your-ai", done: Boolean(profile.assistant_name || profile.assistant_personality) },
    { key: "appearance", title: "Light or dark", body: "Choose how Arovenna looks.", href: "/settings#appearance", done: Boolean(profile.appearance) },
  ];
  const smsOn = !isDemo && canReceiveSms(profile, prefs, { requireVerified: requirePhoneVerification() });
  const replan = plan?.status === "accepted";
  const waiting = activity.pending.length;

  const greetingBlock = (
    <>
      <h1 className="type-display text-[40px] leading-[1.02] sm:text-[54px]">
        {greeting}
        {firstName ? `, ${firstName}` : ""}.
      </h1>
      <p className="mt-3 max-w-[52ch] text-[17px] leading-snug text-muted sm:text-[19px]">{line}</p>
    </>
  );
  const day = (
    <DayView tasks={dayTasks} events={dayEvents} timezone={tz} initialNow={nowMinutes} addTask={<AddTaskForm goals={goals.map((g) => ({ id: g.id, title: g.title }))} />} />
  );
  const dayHeader = <PanelHeader id="your-day-title" title="Your day" action={<CalendarStatus state={calendarState} isDemo={isDemo} />} />;
  const openConversation = (
    <Link
      href="/assistant"
      className="-my-3 inline-flex min-h-11 items-center gap-1 rounded-full text-[14px] font-medium text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
    >
      Open conversation <ArrowUpRight className="size-4" aria-hidden />
    </Link>
  );

  return (
    <PlanSheetProvider
      data={{
        draft: plan?.status === "draft" ? plan : null,
        calendarWritable: calendarState === "writable",
        hasAcceptedPlan: Boolean(accepted.data?.length),
        knowsWakingHours: Boolean(profile.wake_time && profile.sleep_time),
        goals: goals.map((g) => ({ id: g.id, title: g.title })),
        aiConfigured: isAIConfigured(),
        assistantName,
      }}
    >
      {/*
       * Today answers three questions, top to bottom: what have I done (the
       * climb and today's progress), what matters today (focus, habits, the
       * day), and what's next (the Advisor's recommendation). On wide screens
       * the Advisor's console holds the right column. data-layout="wide" lets
       * the app shell give Today a wider canvas.
       */}
      <div data-layout="wide" className="grid items-start gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,410px)]">
        <header className="min-w-0 pt-1 xl:col-start-1 xl:row-start-1">
          <div className="flex items-center justify-between gap-3">
            <p className="type-eyebrow">{formatLongDate(today)}</p>
            <div className="flex items-center gap-2">
              <StreakChip streak={climb.streak} />
              <PlanButton replan={replan} />
            </div>
          </div>
          <div className="mt-3">{greetingBlock}</div>
        </header>

        <div className="grid gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] xl:col-start-1 xl:row-start-2">
          <ClimbPanel climb={climb}>
            <ProgressRing value={dayRatio} size={92} stroke={7} label="Today's progress">
              <span className="flex flex-col items-center leading-none">
                <span className="type-display text-[26px]">{dayRatio == null ? "–" : `${Math.round(dayRatio * 100)}%`}</span>
                <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.1em] text-muted">Today</span>
              </span>
            </ProgressRing>
          </ClimbPanel>
          <section aria-labelledby="focus-title" className="paper flex flex-col rounded-panel p-5 sm:p-6">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 id="focus-title" className="type-display text-[24px] leading-tight">
                Today&apos;s Focus
              </h2>
              <span className="type-num text-[13px] text-muted">{counted.length ? `${doneToday} of ${counted.length} complete` : "Nothing yet"}</span>
            </div>
            <TodaysFocus tasks={focus} />
          </section>
        </div>

        <aside
          aria-label={assistantName}
          className="console flex flex-col gap-6 rounded-[28px] p-5 sm:p-7 xl:sticky xl:top-8 xl:col-start-2 xl:row-span-5 xl:row-start-1"
        >
          <div className="flex items-center gap-3.5">
            <Presence size={44} />
            <div className="min-w-0 flex-1">
              <p className="type-display truncate text-[26px] leading-none">{assistantName}</p>
              <p className="mt-1.5 text-[13px] text-muted">{waiting ? `${waiting === 1 ? "One change is" : `${waiting} changes are`} waiting for your OK` : "Your accountability partner"}</p>
            </div>
          </div>
          <RecommendationCard candidates={candidates} assistantName={assistantName} bare />
          {checkInKind ? <CheckInPrompt kind={checkInKind} assistantName={assistantName} /> : null}
          <QuickActions assistantName={assistantName} />
          {/* Momentum (only when there's real progress to show) belongs to the console on desktop; on phones it follows the day (below). */}
          {momentum.length ? (
            <>
              <div className="hidden h-px bg-hairline xl:block" />
              <GoalRings items={momentum} className="hidden xl:block" />
            </>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-hairline pt-4">
            <AccountabilityStatus assistantName={assistantName} smsOn={smsOn} prefs={prefs} tz={tz} isDemo={isDemo} className="min-w-0 flex-1" />
            {openConversation}
          </div>
        </aside>

        <section aria-labelledby="habits-title" className={cn(panelClass, "p-5 sm:p-6 xl:col-start-1 xl:row-start-3")}>
          <PanelHeader
            id="habits-title"
            title="Today's habits"
            action={
              <Link href="/goals" className="-my-3 inline-flex min-h-11 items-center gap-1 rounded-full text-[13px] font-medium text-muted hover:text-foreground">
                All goals <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            }
          />
          <TodaysHabits habits={habits} today={today} />
          <TodaysReminders reminders={remindersOn(reminders, isoWeekday(today))} nowMinutes={nowMinutes} />
        </section>

        <section aria-labelledby="your-day-title" className={cn(widePanelClass, "min-w-0 sm:p-6 xl:col-start-1 xl:row-start-4")}>
          {dayHeader}
          <DayStrip marks={marks} window={span} timezone={tz} initialNow={nowMinutes} />
          <div className="mt-6">{day}</div>
        </section>

        <div className="grid gap-5 sm:gap-6 md:grid-cols-2 xl:col-start-1 xl:row-start-5">
          <WeekRhythm days={week} total={weekSoFar(week)} className={cn(panelClass, "p-5 sm:p-6")} />
          <ComingUp items={ahead} today={today} days={AHEAD_DAYS} className={cn(panelClass, "p-5 sm:p-6")} />
        </div>
        {momentum.length ? <GoalRings items={momentum} id="momentum-title-narrow" className={cn(panelClass, "p-5 sm:p-6 xl:hidden")} /> : null}
        {isDemo ? null : (
          <div className="xl:col-start-1">
            <SetupChecklist items={setup} />
          </div>
        )}
      </div>
    </PlanSheetProvider>
  );
}
