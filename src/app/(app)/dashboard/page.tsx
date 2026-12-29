import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { ArrowUpRight } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getAssistantActivity, getCheckIns, getCommitments, getGoals, getLatestPlan, getNotificationPreferences, getProgressSince, getTasksBetween, getTasksForDate } from "@/lib/data/queries";
import { canReceiveSms } from "@/lib/notifications/scheduler";
import { requirePhoneVerification } from "@/lib/env";
import { isAIConfigured } from "@/lib/ai/client";
import { summarizeGoalProgress } from "@/lib/progress";
import { resolvePersonalization } from "@/lib/personalization";
import { buildTimeline, interpretDay, recommendations, sleepSignal, type DayEvent, type DayTask } from "@/lib/dashboard/day";
import { addDays, dayPart, formatLongDate, isoWeekday, localDate, localMinutesNow, minutesToTime, monthStart, weekStart } from "@/lib/time";
import { weekRhythm, weekSoFar } from "@/lib/dashboard/overview";
import { financesArea, healthArea, lifeArea, progressArea } from "@/lib/dashboard/areas";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadCalendar } from "@/lib/integrations/calendar/context";
import { syncIfStale } from "@/lib/integrations/calendar/sync";
import { calendarWriteState } from "@/lib/integrations/calendar/mutations";
import { loadFitnessSummary } from "@/lib/integrations/fitness/store";
import { combineDays, loadHealthEntries } from "@/lib/health/entries";
import { buildMoneyContext } from "@/lib/money/ai-context";
import { loadMoneyBase } from "@/lib/money/data";
import { loadActiveDates, loadClimb } from "@/lib/progress/climb";
import { getConnections } from "@/lib/integrations/connections";
import { loadReminders, remindersOn } from "@/lib/reminders";
import { PlanSheetProvider } from "@/components/today/plan-sheet";
import { PlanButton, RecommendationCard } from "@/components/today/recommendation";
import { CheckInPrompt } from "@/components/today/check-in-prompt";
import { AccountabilityStatus } from "@/components/today/overview";
import { StageTrack } from "@/components/brand/climb";
import { TodaysFocus, TodaysHabits, TodaysReminders, type FocusTask, type HabitItem } from "@/components/today/focus";
import { SetupChecklist, type SetupItem } from "@/components/today/setup-checklist";
import { AddTaskForm } from "@/components/dashboard/add-task-form";
import { AreaCard } from "@/components/home/area-card";
import { AskAdvisor } from "@/components/home/ask-advisor";
import { HealthQuickLog } from "@/components/home/health-quick-log";
import { StreakMilestone, TodayClimbProvider, WeekRidge, type WeekDay } from "@/components/home/today-climb";
import { SimulatedFinanceMini } from "@/components/home/coming-soon";
import { GoalClimb } from "@/components/home/goal-climb";
import { CustomizeHome } from "@/components/home/customize-home";
import { readHomeLayout, shows } from "@/lib/home-layout";
import { climbGoals } from "@/lib/dashboard/goal-climb";
import { sampleRecurring, sampleTransactions } from "@/lib/demo/sample-money";
import { budgetStatus } from "@/lib/money/summary";
import { categoryLabel } from "@/lib/money/categories";
import { money as usd } from "@/lib/money/format";
import { FeatureList, catalogStatus, type EverythingItem } from "@/components/home/everything";
import { integrationCatalog } from "@/lib/integrations/catalog";
import { serverCapabilities } from "@/lib/integrations/capabilities";
import { Presence } from "@/components/ui/presence";

export const metadata: Metadata = { title: "Home" };

const HEALTH_DAYS = 8;

/** Someone who finished The Ascent in the last day gets the Advisor's welcome. */
function withinADay(iso: string): boolean {
  return Date.now() - Date.parse(iso) < 86_400_000;
}

/**
 * Home answers four questions and nothing more: where am I (the greeting and
 * one honest line, and the four life areas), what matters today (Today's
 * focus), am I making progress (Progress), and what should I do next (the
 * Advisor's one recommendation, and a field to ask it anything). The Advisor
 * waits to be asked; it doesn't fill the page with messages. Every number
 * comes from the person's own data and says where it came from.
 */
export default async function HomePage() {
  const { supabase, userId, profile, isDemo } = await requireOnboardedUser();
  const { assistantName } = resolvePersonalization(profile);
  const tz = profile.timezone || "UTC";
  const today = localDate(tz);
  const part = dayPart(tz);
  const nowMinutes = localMinutesNow(tz);
  const monday = weekStart(today);

  const [tasks, goals, progress, checkIns, plan, prefs, activity, calendar, accepted, calendarState, fitness, weekTasks, routines, climb, activeDates, connections, reminders, entries, moneyBase] = await Promise.all([
    getTasksForDate(supabase, userId, today),
    getGoals(supabase, userId, ["active"]),
    getProgressSince(supabase, userId, [monthStart(today), monday, addDays(today, -1)].sort()[0]),
    getCheckIns(supabase, userId, today),
    getLatestPlan(supabase, userId, today),
    getNotificationPreferences(supabase, userId),
    getAssistantActivity(supabase, userId),
    loadCalendar(supabase, userId, { tz, from: today, days: 1 }),
    supabase.from("daily_plans").select("id").eq("user_id", userId).eq("plan_date", today).eq("status", "accepted").limit(1),
    isDemo ? Promise.resolve("not_connected" as const) : calendarWriteState(supabase, userId),
    loadFitnessSummary(supabase, userId, { tz, today, days: HEALTH_DAYS }).catch(() => null),
    getTasksBetween(supabase, userId, monday, addDays(monday, 6)),
    getCommitments(supabase, userId),
    loadClimb(supabase, userId, today),
    loadActiveDates(supabase, userId, addDays(today, -14)).catch(() => [] as string[]),
    getConnections(supabase, userId),
    loadReminders(supabase, userId).catch(() => []),
    loadHealthEntries(supabase, userId, addDays(today, -(HEALTH_DAYS - 1))).catch(() => []),
    loadMoneyBase(supabase, userId, { since: monthStart(addDays(monthStart(today), -95)) })
      .then((base) => ({ budgets: base.budgets, ctx: buildMoneyContext(base, today) }))
      .catch(() => null),
  ]);

  const money = moneyBase?.ctx ?? null;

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
  const healthDays = combineDays(
    Array.from({ length: HEALTH_DAYS }, (_, i) => addDays(today, i - (HEALTH_DAYS - 1))),
    fitness?.days ?? [],
    entries,
  );

  const line = interpretDay({ timeline, nowMinutes, dayPart: part, sleep: fitness ? sleepSignal(fitness.days, today) : null });
  const candidates = recommendations({ assistantName, timeline, nowMinutes, intention, pendingConfirmations: activity.pending, goals, summaries });

  const firstName = profile.display_name?.trim().split(/\s+/)[0];
  const greeting = { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" }[part];
  const hasDay = dayTasks.length > 0 || dayEvents.length > 0;
  const checkInKind =
    part === "morning" && !intention && hasDay ? "morning" : part === "evening" && !checkIns.some((c) => c.kind === "evening" && c.check_in_date === today) ? "evening" : null;

  const taskGoal = new Map(tasks.map((t) => [t.id, t.goal_id]));
  const counted = dayTasks.filter((t) => t.status !== "skipped");
  const doneToday = counted.filter((t) => t.status === "done").length;
  const focus: FocusTask[] = [...counted]
    .sort((a, b) => Number(b.isPriority) - Number(a.isPriority) || Number(a.status === "done") - Number(b.status === "done") || (a.start ?? "99").localeCompare(b.start ?? "99") || a.sortOrder - b.sortOrder)
    .map((t) => ({ id: t.id, title: t.title, status: t.status, start: t.start, isPriority: t.isPriority, goalTitle: t.goalTitle, goalId: taskGoal.get(t.id) ?? null }));

  const now = minutesToTime(nowMinutes);
  const nextEvent = dayEvents.filter((e) => !e.allDay && e.start && e.start >= now).sort((a, b) => a.start!.localeCompare(b.start!))[0];
  const nextTask = dayTasks.filter((t) => t.status === "pending" && t.start && t.start >= now).sort((a, b) => a.start!.localeCompare(b.start!))[0];
  const next =
    nextEvent && (!nextTask || nextEvent.start! <= nextTask.start!)
      ? { title: nextEvent.title, start: nextEvent.start, kind: "event" as const }
      : nextTask
        ? { title: nextTask.title, start: nextTask.start, kind: "task" as const }
        : null;
  const dow = isoWeekday(today);
  const connected = (p: string) => connections.some((c) => c.provider === p);
  const week = weekSoFar(weekRhythm(weekTasks, monday, today));

  const areas = [
    lifeArea({
      tasksPlanned: counted.length,
      tasksDone: doneToday,
      next,
      routinesToday: routines.filter((r) => r.days_of_week.includes(dow)).length,
      remindersToday: remindersOn(reminders, dow).length,
      calendarConnected: connected("google_calendar") || connected("apple_calendar"),
    }),
    healthArea({ today, days: healthDays, syncedFrom: fitness?.sources ?? [], workoutDates: fitness?.workouts.map((w) => w.date) ?? [] }),
    financesArea(money),
    progressArea({ climb, goals: [...summaries.values()], weekDone: week.done, weekPlanned: week.planned }),
  ];

  // In the demo every number is sample data, and the cards say so.
  if (isDemo)
    for (const a of areas)
      if (!a.empty) {
        a.source = "Sample data";
        a.cta = a.key === "finances" ? { label: "Try the savings what-if", href: "/money#whatif-title" } : a.key === "health" ? { label: "Explore two weeks", href: "/health#explore-title" } : null;
      }

  const smsOn = !isDemo && canReceiveSms(profile, prefs, { requireVerified: requirePhoneVerification() });
  // Everything Arovenna does, with each part's real state.
  const caps = serverCapabilities();
  const catalog = new Map(integrationCatalog(caps).map((i) => [i.key, i]));
  const banksConnected = (money?.connectedInstitutions ?? 0) > 0;
  const fromCatalog = (key: string, name?: string) => {
    const i = catalog.get(key)!;
    const on = key === "plaid" ? banksConnected : key === "sms" ? smsOn : key === "email" ? Boolean(prefs?.email_enabled) && !isDemo : connected(key);
    return { name: name ?? i.name, status: catalogStatus(i, on), href: isDemo ? undefined : i.href };
  };
  // Every planned feature, on Home, with its real state (never "connected" without a connection).
  const bankState = banksConnected ? "connected" : caps.plaid && !isDemo ? "connect" : "coming_soon";
  const features: Record<"life" | "health" | "finances" | "progress" | "advisor", EverythingItem[]> = {
    life: [
      { name: "Daily plan and time blocks", status: "ready", href: "/plan" },
      { name: "Tasks and priorities", status: "ready", href: "/plan" },
      { name: "Routines and habits", status: "ready", href: "/plan/routines" },
      { name: "Reminders", status: "ready", href: "/plan" },
      { name: "Weekly planning", status: "ready", href: "/plan" },
      fromCatalog("google_calendar"),
      fromCatalog("outlook_calendar"),
      fromCatalog("apple_calendar"),
    ],
    health: [
      { name: "Log sleep, energy and workouts", status: "ready", href: "/health#log" },
      { name: "Two-week trends", status: "ready", href: "/health" },
      { name: "Habits and your body", status: "ready", href: "/health#corr-title" },
      fromCatalog("apple_health", "Apple Health: steps, sleep, workouts"),
      fromCatalog("health_connect", "Health Connect: steps, sleep, workouts"),
      fromCatalog("samsung_health"),
      fromCatalog("fitbit"),
      fromCatalog("garmin"),
      fromCatalog("oura"),
    ],
    finances: [
      { name: "Accounts and balances", status: "ready", href: "/money#accounts-title" },
      { name: "Log spending and income", status: "ready", href: "/money" },
      { name: "Import a bank CSV", status: "ready", href: "/money" },
      { name: "Monthly budget", status: "ready", href: "/money#budget-title" },
      { name: "Savings goals", status: "ready", href: "/money#goals-title" },
      { name: "Savings what-if", status: "ready", href: "/money#whatif-title" },
      { name: "Bills and recurring payments", status: "ready", href: "/money/recurring" },
      { name: "Net worth", status: "ready", href: "/money" },
      { name: "Link your bank (Pro)", status: bankState, href: isDemo ? undefined : "/money#accounts-title" },
    ],
    progress: [
      { name: "Goals and milestones", status: "ready", href: "/goals" },
      { name: "Weekly review", status: "ready", href: "/review" },
      { name: "Monthly and yearly progress", status: "ready", href: "/progress?range=year" },
      { name: "Habit consistency", status: "ready", href: "/progress" },
      { name: "Saved milestones", status: "ready", href: "/progress/milestones" },
      { name: "Personal development insights", status: "coming_soon" },
    ],
    advisor: [
      fromCatalog("openai", "Conversations and planning"),
      { name: "Morning and evening check-ins", status: "ready", href: "/assistant" },
      { name: "Advisor style", status: "ready", href: "/settings#your-ai" },
      fromCatalog("sms", "Text check-ins"),
      fromCatalog("email", "Email check-ins"),
      fromCatalog("push"),
    ],
  };
  // The demo's spending, simulated in memory exactly as on its Finances page.
  const simulated = isDemo && !banksConnected && money
    ? (() => {
        const st = budgetStatus(moneyBase?.budgets ?? [], sampleTransactions(today), today, sampleRecurring(today));
        return {
          spent: usd(st.spent),
          budget: st.total ? usd(st.total.budget) : null,
          left: st.total ? usd(st.total.remaining) : null,
          categories: st.categories.slice(0, 3).map((c) => ({ label: categoryLabel(c.category), pct: (c.spent / Math.max(1, c.budget)) * 100, over: c.spent > c.budget })),
        };
      })()
    : null;
  const loggedToday = entries
    .filter((e) => e.date === today)
    .map((e) => (e.kind === "sleep" ? "sleep" : e.kind === "recovery" ? "energy" : "move"));

  // This week as seven camps; a fresh start on Mondays, the 1st, or after a few quiet days.
  const activeSet = new Set(activeDates);
  // Days before they started aren't "missed".
  const startedOn = profile.onboarding_completed_at ? localDate(tz, new Date(profile.onboarding_completed_at)) : null;
  const weekDays: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const label = ["M", "T", "W", "T", "F", "S", "S"][i];
    const state: WeekDay["state"] =
      date > today ? "future" : activeSet.has(date) ? "active" : date === today ? "today" : startedOn && date < startedOn ? "future" : climb.restDays.includes(date) ? "rest" : "missed";
    return { date, label, state };
  });
  const restUsed = climb.restDays.some((d) => d >= monday);
  const lastActive = [...activeSet].filter((d) => d < today).sort().at(-1) ?? null;
  const quiet = !climb.activeToday && lastActive != null && lastActive <= addDays(today, -3);
  const freshStart = dow === 1 ? "A new week" : today.endsWith("-01") ? "A new month" : quiet ? "A fresh start" : null;

  const prompts = ["Am I on track with my goals?", "What should I prioritize this week?", money ? "How much can I realistically save this month?" : "I'm struggling to stay consistent"];
  const justArrived = profile.onboarding_completed_at ? withinADay(profile.onboarding_completed_at) : false;

  const setup: SetupItem[] = [
    { key: "rhythm", title: "Your daily rhythm", body: "Wake, sleep and work hours, so plans fit real life.", href: "/settings#schedule", done: Boolean(profile.wake_time && profile.sleep_time) },
    { key: "goals", title: "Another goal or habit", body: "Arovenna works best with two or three.", href: "/goals?new=1", done: goals.length >= 2 },
    { key: "calendar", title: "Connect your calendar", body: "Plan around what's already booked.", href: "/settings#integrations", done: connected("google_calendar") || connected("apple_calendar") },
    { key: "health", title: "Health data", body: "Steps, sleep and workouts from your phone.", href: "/health", done: connected("apple_health") || connected("health_connect") },
    { key: "checkins", title: "Check-ins", body: `Let ${assistantName} reach you by text or email.`, href: "/settings#email-checkins", done: Boolean(prefs?.email_enabled) || canReceiveSms(profile, prefs, { requireVerified: false }) },
    { key: "advisor", title: "Meet your Advisor", body: "Give it a name and a voice that suits you.", href: "/settings#your-ai", done: Boolean(profile.assistant_name || profile.assistant_personality) },
    { key: "appearance", title: "Light or dark", body: "Choose how Arovenna looks.", href: "/settings#appearance", done: Boolean(profile.appearance) },
  ];
  const waiting = activity.pending.length;
  const climbs = climbGoals(goals, summaries);
  const layout = readHomeLayout(profile.home_layout);
  const show = (k: Parameters<typeof shows>[1]) => shows(layout, k);
  // Daily goals: the recurring ones (every day, week or month), each one tap to log.
  const COUNT_UNITS = new Set([null, "times", "sessions", "workouts", "days"]);
  const habits: HabitItem[] = goals
    .filter((g) => g.goal_type === "recurring")
    .sort((a, b) => a.rank - b.rank)
    .map((g) => {
      const sm = summaries.get(g.id)!;
      return { id: g.id, title: g.title, label: sm.label, ratio: sm.ratio, pace: sm.pace, quickLog: COUNT_UNITS.has(g.target_unit) };
    });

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
       * Phones: greeting, the Advisor, today's focus, the four areas. Wide
       * screens: the same order on the left, with the Advisor holding the
       * right column. data-layout="wide" gives Home the wider canvas.
       */}
      <div data-layout="wide" className="grid grid-cols-1 items-start gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,430px)]">
        <header className="stagger min-w-0 pt-1 xl:col-start-1 xl:row-start-1">
          <div className="flex items-center justify-between gap-3">
            <p className="type-eyebrow">{formatLongDate(today)}</p>
            <div className="flex items-center gap-2">
              <CustomizeHome layout={layout} />
              <PlanButton replan={plan?.status === "accepted"} />
            </div>
          </div>
          <h1 className="type-display mt-3 text-[40px] leading-[1.02] sm:text-[54px]">
            {greeting}
            {firstName ? (
              <>
                , <em>{firstName}.</em>
              </>
            ) : (
              "."
            )}
          </h1>
          <p className="mt-3 max-w-[52ch] text-[17px] leading-snug text-muted sm:text-[19px]">{line}</p>
        </header>


        <div className="flex min-w-0 flex-col gap-5 sm:gap-6 xl:col-start-1 xl:row-start-2">
          <StreakMilestone streak={climb.streak} activeToday={climb.activeToday} />
          {freshStart ? (
            <Link
              href={`/assistant?q=${encodeURIComponent("Help me choose this week's one focus")}`}
              className="group flex items-center justify-between gap-4 rounded-[24px] border border-gold/40 bg-[color-mix(in_oklab,var(--gold)_8%,var(--surface-raised))] p-4 transition-colors hover:border-gold/70 sm:p-5"
            >
              <span>
                <span className="block text-[12px] font-semibold uppercase tracking-[0.18em] text-gold-ink">{freshStart}</span>
                <span className="type-display mt-0.5 block text-[22px] leading-tight">What&apos;s the one thing for this week?</span>
              </span>
              <ArrowUpRight className="size-5 shrink-0 text-gold-ink transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ) : null}
          {show("climb") ? <GoalClimb goals={climbs} /> : null}
          {show("today") ? (
          <TodayClimbProvider initialDone={doneToday} initialTotal={counted.length}>
            <section aria-labelledby="focus-title" className="flex flex-col gap-3 rounded-panel bg-surface-raised p-4 shadow-card sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
                <h2 id="focus-title" className="type-display text-[28px] leading-none">
                  Today
                </h2>
                <WeekRidge days={weekDays} streak={climb.streak} restUsed={restUsed} />
              </div>
              <div className="px-1">
                <TodaysFocus tasks={focus} />
                <TodaysReminders reminders={remindersOn(reminders, dow)} nowMinutes={nowMinutes} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-1 pt-3">
                <AddTaskForm goals={goals.map((g) => ({ id: g.id, title: g.title }))} />
                <Link href="/plan" className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-muted hover:text-foreground">
                  Your whole day <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </section>
          </TodayClimbProvider>
          ) : null}
          {show("daily") ? (
            <section aria-labelledby="daily-title" className="rounded-panel bg-surface-raised p-5 shadow-card">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 id="daily-title" className="type-display text-[26px] leading-none">
                  Daily goals
                </h2>
                <Link href="/goals?new=1" className="inline-flex min-h-11 items-center text-[13px] font-medium text-muted hover:text-foreground">
                  Add a daily goal
                </Link>
              </div>
              <p className="mb-4 mt-1 text-[13px] text-muted">The small things you repeat. Your long-term goals are the mountains above.</p>
              <TodaysHabits habits={habits} today={today} />
            </section>
          ) : null}
        </div>

        <aside aria-label={assistantName} className="console flex flex-col gap-5 rounded-[28px] p-5 sm:p-7 xl:sticky xl:top-8 xl:col-start-2 xl:row-span-3 xl:row-start-1">
          <div className="flex items-center gap-3.5">
            <Presence size={44} />
            <div className="min-w-0 flex-1">
              <p className="type-display truncate text-[26px] leading-none">{assistantName}</p>
              <p className="mt-1.5 text-[13px] text-muted">{waiting ? `${waiting === 1 ? "One change is" : `${waiting} changes are`} waiting for your OK` : "Your accountability partner"}</p>
            </div>
          </div>
          {justArrived && !counted.some((t) => t.status === "done") ? (
            <p className="text-[15px] leading-relaxed">
              Welcome{firstName ? `, ${firstName}` : ""}. We&apos;ve established where you want to go. Now let&apos;s work on getting there. I&apos;ll help you organize your time, keep track of your progress and adjust when life doesn&apos;t go according to plan.
            </p>
          ) : null}
          <RecommendationCard candidates={candidates} assistantName={assistantName} bare ask={false} tomorrow={addDays(today, 1)} />
          {checkInKind ? <CheckInPrompt kind={checkInKind} assistantName={assistantName} /> : null}
          <AskAdvisor assistantName={assistantName} prompts={prompts} />
          {show("features") ? (
          <div>
            <p className="text-[12px] font-semibold text-muted">What {assistantName} can do</p>
            <FeatureList items={features.advisor} label={`What ${assistantName} can do`} />
          </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-hairline pt-4">
            <AccountabilityStatus assistantName={assistantName} smsOn={smsOn} prefs={prefs} tz={tz} isDemo={isDemo} className="min-w-0 flex-1" />
            <Link href="/assistant" className="-my-3 inline-flex min-h-11 items-center gap-1 rounded-full text-[14px] font-medium text-muted transition-colors hover:text-foreground">
              Open conversation <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          </div>
        </aside>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 xl:col-start-1 xl:row-start-3">
          {areas.filter((a) => show(a.key)).map((a) => (
            <AreaCard key={a.key} area={a}>
              {a.key === "health" ? <HealthQuickLog today={today} logged={loggedToday} /> : null}
              {a.key === "finances" && simulated ? <SimulatedFinanceMini {...simulated} /> : null}
              {a.key === "progress" ? <StageTrack stage={climb.stage} className="relative z-10 mt-5" /> : null}
              {show("features") ? <FeatureList items={features[a.key]} label={`${a.title}: everything here`} /> : null}
            </AreaCard>
          ))}
        </div>

        {isDemo ? null : (
          <div className="xl:col-start-1">
            <SetupChecklist items={setup} />
          </div>
        )}
      </div>
    </PlanSheetProvider>
  );
}
