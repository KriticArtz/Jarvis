import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { ArrowUpRight } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getAssistantActivity, getCheckIns, getCommitments, getGoals, getLatestPlan, getNotificationPreferences, getProgressSince, getTasksBetween, getTasksForDate } from "@/lib/data/queries";
import { canReceiveSms } from "@/lib/notifications/scheduler";
import { plaidConfig, requirePhoneVerification } from "@/lib/env";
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
import { TodaysFocus, TodaysReminders, type FocusTask } from "@/components/today/focus";
import { SetupChecklist, type SetupItem } from "@/components/today/setup-checklist";
import { AddTaskForm } from "@/components/dashboard/add-task-form";
import { AreaCard } from "@/components/home/area-card";
import { AskAdvisor } from "@/components/home/ask-advisor";
import { HealthQuickLog } from "@/components/home/health-quick-log";
import { StreakMilestone, TodayClimbProvider, TodayRing, WeekRidge, type WeekDay } from "@/components/home/today-climb";
import { BankPreview, CalendarPreview, DevicePreview, SimulatedFinanceMini } from "@/components/home/coming-soon";
import { sampleRecurring, sampleTransactions } from "@/lib/demo/sample-money";
import { budgetStatus } from "@/lib/money/summary";
import { categoryLabel } from "@/lib/money/categories";
import { money as usd } from "@/lib/money/format";
import { Everything, catalogStatus, type EverythingGroup } from "@/components/home/everything";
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

  const counted = dayTasks.filter((t) => t.status !== "skipped");
  const doneToday = counted.filter((t) => t.status === "done").length;
  const focus: FocusTask[] = [...counted]
    .sort((a, b) => Number(b.isPriority) - Number(a.isPriority) || Number(a.status === "done") - Number(b.status === "done") || (a.start ?? "99").localeCompare(b.start ?? "99") || a.sortOrder - b.sortOrder)
    .map((t) => ({ id: t.id, title: t.title, status: t.status, start: t.start, isPriority: t.isPriority, goalTitle: t.goalTitle }));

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
      calendarConnected: connected("google_calendar"),
    }),
    healthArea({ today, days: healthDays, syncedFrom: fitness?.sources ?? [], workoutDates: fitness?.workouts.map((w) => w.date) ?? [] }),
    financesArea(money, { banksAvailable: Boolean(plaidConfig()) && !isDemo }),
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
  const everything: EverythingGroup[] = [
    {
      title: "Life",
      line: "Your day, your plans and the things you said you'd do.",
      items: [
        { name: "Daily plan", status: "ready", href: "/plan" },
        { name: "Routines and reminders", status: "ready", href: "/plan" },
        fromCatalog("google_calendar"),
        fromCatalog("outlook_calendar"),
        fromCatalog("apple_calendar"),
      ],
    },
    {
      title: "Advisor",
      line: `${assistantName} plans with you and checks in.`,
      items: [fromCatalog("openai", "Conversations and planning"), fromCatalog("sms", "Text check-ins"), fromCatalog("email", "Email check-ins"), fromCatalog("push")],
    },
    {
      title: "Health",
      line: "Sleep, activity and recovery, as context for your plans.",
      items: [{ name: "Log by hand", status: "ready", href: "/health#log" }, fromCatalog("apple_health"), fromCatalog("health_connect"), fromCatalog("fitbit"), fromCatalog("garmin"), fromCatalog("oura")],
    },
    {
      title: "Finances",
      line: "Spending, budgets and savings goals, accurately sourced.",
      items: [
        { name: "Savings goals", status: "ready", href: "/money" },
        { name: "Monthly budget", status: "ready", href: "/money" },
        fromCatalog("plaid", "Bank accounts"),
        { name: "Bills and subscriptions", status: banksConnected ? "connected" : caps.plaid ? "connect" : "coming_soon", href: isDemo ? undefined : "/money" },
        { name: "Investments and net worth", status: "coming_soon" },
      ],
    },
    {
      title: "Progress",
      line: "Your climb, goals, milestones and reviews.",
      items: [
        { name: "Goals and milestones", status: "ready", href: "/goals" },
        { name: "Weekly review", status: "ready", href: "/review" },
        { name: "Monthly review", status: "ready", href: "/progress" },
      ],
    },
  ];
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
  const bankStatus = caps.plaid ? "connect" : "coming_soon";
  const calendarStatus = caps.google ? "connect" : "coming_soon";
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
    { key: "calendar", title: "Connect your calendar", body: "Plan around what's already booked.", href: "/settings#integrations", done: connected("google_calendar") },
    { key: "health", title: "Health data", body: "Steps, sleep and workouts from your phone.", href: "/health", done: connected("apple_health") || connected("health_connect") },
    { key: "checkins", title: "Check-ins", body: `Let ${assistantName} reach you by text or email.`, href: "/settings#email-checkins", done: Boolean(prefs?.email_enabled) || canReceiveSms(profile, prefs, { requireVerified: false }) },
    { key: "advisor", title: "Meet your Advisor", body: "Give it a name and a voice that suits you.", href: "/settings#your-ai", done: Boolean(profile.assistant_name || profile.assistant_personality) },
    { key: "appearance", title: "Light or dark", body: "Choose how Arovenna looks.", href: "/settings#appearance", done: Boolean(profile.appearance) },
  ];
  const waiting = activity.pending.length;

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
        <header className="min-w-0 pt-1 xl:col-start-1 xl:row-start-1">
          <div className="flex items-center justify-between gap-3">
            <p className="type-eyebrow">{formatLongDate(today)}</p>
            <div className="flex items-center gap-2">
              <PlanButton replan={plan?.status === "accepted"} />
            </div>
          </div>
          <h1 className="type-display mt-3 text-[40px] leading-[1.02] sm:text-[54px]">
            {greeting}
            {firstName ? `, ${firstName}` : ""}.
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
          <TodayClimbProvider initialDone={doneToday} initialTotal={counted.length}>
            <section aria-labelledby="focus-title" className="flex flex-col gap-4 rounded-panel bg-surface-raised p-4 shadow-card sm:p-5">
              <h2 id="focus-title" className="sr-only">
                Today&apos;s climb
              </h2>
              <TodayRing part={part} />
              <div className="px-1">
                <WeekRidge days={weekDays} streak={climb.streak} restUsed={restUsed} />
              </div>
              <div className="border-t border-hairline px-1 pt-2">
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
          <RecommendationCard candidates={candidates} assistantName={assistantName} bare ask={false} />
          {checkInKind ? <CheckInPrompt kind={checkInKind} assistantName={assistantName} /> : null}
          <AskAdvisor assistantName={assistantName} prompts={prompts} />
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-hairline pt-4">
            <AccountabilityStatus assistantName={assistantName} smsOn={smsOn} prefs={prefs} tz={tz} isDemo={isDemo} className="min-w-0 flex-1" />
            <Link href="/assistant" className="-my-3 inline-flex min-h-11 items-center gap-1 rounded-full text-[14px] font-medium text-muted transition-colors hover:text-foreground">
              Open conversation <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          </div>
        </aside>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 xl:col-start-1 xl:row-start-3">
          {areas.map((a) => (
            <AreaCard key={a.key} area={a}>
              {a.key === "life" && !connected("google_calendar") ? <CalendarPreview status={calendarStatus} /> : null}
              {a.key === "health" ? <HealthQuickLog today={today} logged={loggedToday} /> : null}
              {a.key === "health" && !isDemo && !(fitness?.sources.length) ? <DevicePreview /> : null}
              {a.key === "finances" && !banksConnected && !isDemo ? <BankPreview status={bankStatus} /> : null}
              {a.key === "finances" && simulated ? <SimulatedFinanceMini {...simulated} /> : null}
              {a.key === "progress" ? <StageTrack stage={climb.stage} className="relative z-10 mt-5" /> : null}
            </AreaCard>
          ))}
        </div>

        <div className="xl:col-start-1">
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-panel border border-hairline px-5 text-[14px] font-medium hover:border-gold/50 [&::-webkit-details-marker]:hidden">
              <span>
                Everything in Arovenna{" "}
                <span className="font-normal text-muted">
                  · {everything.flatMap((g) => g.items).filter((i) => i.status === "ready" || i.status === "connected").length} ready now, {everything.flatMap((g) => g.items).filter((i) => i.status === "coming_soon").length} coming
                </span>
              </span>
              <span className="text-muted transition-transform group-open:rotate-180" aria-hidden>
                ⌄
              </span>
            </summary>
            <div className="mt-4">
              <Everything groups={everything} isDemo={isDemo} />
            </div>
          </details>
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
