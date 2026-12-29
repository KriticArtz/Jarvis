import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Trophy } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getGoals, getProgressSince, getTasksBetween } from "@/lib/data/queries";
import { loadActiveDates, computeClimb } from "@/lib/progress/climb";
import { summarizeGoalProgress } from "@/lib/progress";
import { goalMilestones } from "@/lib/progress/milestones";
import { loadFitnessSummary } from "@/lib/integrations/fitness/store";
import { addDays, daysBetweenInclusive, localDate, monthStart, weekStart } from "@/lib/time";
import { PageHeader } from "@/components/ui/card";
import { TabLinks } from "@/components/ui/tab-links";
import { ProgressBar, ProgressRing } from "@/components/ui/progress-bar";
import { ProgressNav } from "@/components/app/progress-nav";
import { ClimbPanel } from "@/components/brand/climb";
import { ShareButton } from "@/components/shell/share-button";
import { BarChart, Stat, type BarDatum } from "@/components/brand/charts";
import { CategoryTile } from "@/components/goals/category";

export const metadata: Metadata = { title: "Progress" };

const RANGES = { week: "Week", month: "Month", year: "Year" } as const;
type Range = keyof typeof RANGES;
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...o, timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/**
 * Progress: what the user actually did, over a week, a month or a year.
 * Follow-through (tasks done of tasks planned), consistency (active days),
 * goals reached, habit periods hit, and each area of life by its goals'
 * real progress. Every figure is computed from their own records.
 */
export default async function ProgressPage({ searchParams }: PageProps<"/progress">) {
  const { supabase, userId, profile } = await requireOnboardedUser();
  const tz = profile.timezone || "UTC";
  const today = localDate(tz);
  const params = await searchParams;
  const range: Range = params.range === "month" || params.range === "year" ? params.range : "week";
  const start = range === "week" ? weekStart(today) : range === "month" ? monthStart(today) : `${today.slice(0, 4)}-01-01`;
  const elapsed = daysBetweenInclusive(start, today);
  const trendStart = range === "year" ? start : addDays(weekStart(today), -7 * 7);
  const since = [start, trendStart, addDays(today, -120)].sort()[0];

  const [goals, tasks, dates, fitness] = await Promise.all([
    getGoals(supabase, userId, ["active", "paused", "completed"]),
    getTasksBetween(supabase, userId, start, today),
    loadActiveDates(supabase, userId, since),
    loadFitnessSummary(supabase, userId, { tz, today, days: Math.min(elapsed, 30) }).catch(() => null),
  ]);
  const progress = await getProgressSince(supabase, userId, "1970-01-01", goals.map((g) => g.id));
  const climb = computeClimb(dates, today);

  const planned = tasks.filter((t) => t.status !== "skipped");
  const done = planned.filter((t) => t.status === "done").length;
  const followThrough = planned.length ? done / planned.length : null;
  const activeInRange = new Set(dates.filter((d) => d >= start && d <= today)).size;
  const completedGoals = goals.filter((g) => g.status === "completed" && g.completed_at && g.completed_at.slice(0, 10) >= start);
  const active = goals.filter((g) => g.status === "active");

  // Habit consistency: recurring goals' recent periods hit.
  const habits = active
    .filter((g) => g.goal_type === "recurring" && g.target_value)
    .map((g) => {
      const m = goalMilestones(g, progress, today, range === "week" ? 4 : range === "month" ? 6 : 12).filter((x) => !x.current);
      return { g, hit: m.filter((x) => x.reached).length, total: m.length };
    })
    .filter((h) => h.total > 0);

  // Areas of life: each category's active goals, by their real current progress.
  const areas = new Map<string, number[]>();
  for (const g of active) {
    const r = summarizeGoalProgress(g, progress, today).ratio;
    if (r == null) continue;
    const k = g.category.toLowerCase();
    areas.set(k, [...(areas.get(k) ?? []), r]);
  }
  const areaRows = [...areas.entries()].map(([k, rs]) => ({ k, ratio: rs.reduce((a, b) => a + b, 0) / rs.length, n: rs.length })).sort((a, b) => b.ratio - a.ratio);

  // Trend: active days per week (last 8 weeks) or per month (this year).
  const dateSet = new Set(dates);
  const trend: BarDatum[] =
    range === "year"
      ? Array.from({ length: Number(today.slice(5, 7)) }, (_, i) => {
          const m = `${today.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`;
          const n = [...dateSet].filter((d) => d.startsWith(m)).length;
          return { key: m, label: fmt(`${m}-01`, { month: "narrow" }), title: fmt(`${m}-01`, { month: "long" }), value: n };
        })
      : Array.from({ length: 8 }, (_, i) => {
          const w = addDays(weekStart(today), -7 * (7 - i));
          let n = 0;
          for (let k = 0; k < 7; k++) if (dateSet.has(addDays(w, k))) n++;
          return { key: w, label: fmt(w, { month: "numeric", day: "numeric" }), title: `Week of ${fmt(w, { month: "short", day: "numeric" })}`, value: n };
        });

  const tabs = (Object.keys(RANGES) as Range[]).map((r) => ({ href: r === "week" ? "/progress" : `/progress?range=${r}`, label: RANGES[r], active: r === range }));
  const rangeLabel = range === "week" ? "this week" : range === "month" ? "this month" : "this year";

  return (
    <div className="flex flex-col gap-5">
      <ProgressNav />
      <PageHeader title="Progress" subtitle="What you've actually done, and where it's taking you." action={<TabLinks label="Range" items={tabs} />} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section aria-labelledby="follow-title" className="flex flex-col items-center justify-center gap-4 rounded-panel bg-surface-raised p-6 text-center shadow-card">
          <h2 id="follow-title" className="type-eyebrow">
            Follow-through {rangeLabel}
          </h2>
          <ProgressRing value={followThrough} size={168} stroke={11} label={`Follow-through ${rangeLabel}`}>
            <span className="flex flex-col items-center">
              <span className="type-display text-[44px] leading-none">{followThrough == null ? "–" : `${Math.round(followThrough * 100)}%`}</span>
              <span className="mt-1 text-[12px] text-muted">of planned tasks done</span>
            </span>
          </ProgressRing>
          <p className="type-num text-[14px] text-muted">{planned.length ? `${done} of ${planned.length} tasks` : `No tasks planned ${rangeLabel} yet`}</p>
          {done > 0 ? (
            <ShareButton
              label="Share my progress"
              text={`I finished ${done} of ${planned.length} planned steps ${rangeLabel}${climb.streak > 1 ? ` and I'm on a ${climb.streak}-day streak` : ""}. Climbing with Arovenna.`}
            />
          ) : null}
        </section>
        <ClimbPanel climb={climb} href={null} />
      </div>

      <section className="grid grid-cols-2 gap-5 rounded-panel bg-surface-raised p-5 shadow-card sm:grid-cols-4 sm:p-6">
        <Stat label="Active days" value={String(activeInRange)} note={`of ${elapsed} ${rangeLabel}`} />
        <Stat label="Streak" value={String(climb.streak)} unit={climb.streak === 1 ? "day" : "days"} />
        <Stat label="Goals reached" value={String(completedGoals.length)} note={rangeLabel} />
        <Stat label="Active goals" value={String(active.length)} />
      </section>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section aria-labelledby="trend-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="trend-title" className="type-eyebrow mb-4">
            Consistency · active days per {range === "year" ? "month" : "week"}
          </h2>
          <BarChart data={trend} caption={`Active days per ${range === "year" ? "month" : "week"}`} />
        </section>
        <section aria-labelledby="areas-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="areas-title" className="type-eyebrow mb-4">
            Areas of life
          </h2>
          {areaRows.length ? (
            <ul className="flex flex-col gap-3.5">
              {areaRows.map((a) => (
                <li key={a.k} className="flex items-center gap-3">
                  <CategoryTile category={a.k} className="size-9 rounded-[10px]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3 text-[14px]">
                      <span className="font-medium capitalize">{a.k}</span>
                      <span className="type-num text-muted">{Math.round(a.ratio * 100)}%</span>
                    </div>
                    <ProgressBar className="mt-1.5" value={a.ratio} label={`${a.k} progress`} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-muted">Goals with a measurable target show up here by area: fitness, money, career and more.</p>
          )}
          <p className="mt-4 text-[12px] text-muted">Each area averages its active goals&apos; progress for the current period.</p>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section aria-labelledby="habits-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="habits-title" className="type-eyebrow mb-4">
            Habit consistency
          </h2>
          {habits.length ? (
            <ul className="flex flex-col gap-3">
              {habits.map(({ g, hit, total }) => (
                <li key={g.id}>
                  <Link href={`/goals/${g.id}`} className="flex items-baseline justify-between gap-3 text-[14px] hover:underline">
                    <span className="truncate font-medium">{g.title}</span>
                    <span className="type-num shrink-0 text-muted">
                      {hit} of last {total} {g.period}s
                    </span>
                  </Link>
                  <ProgressBar className="mt-1.5" value={hit / total} label={`${g.title} consistency`} tone={hit / total >= 0.75 ? "success" : "accent"} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-muted">Recurring goals with a target show how often you hit them, period by period, once a full period has passed.</p>
          )}
        </section>
        <section aria-labelledby="body-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="body-title" className="type-eyebrow mb-4">
            Health &amp; milestones
          </h2>
          {fitness ? (
            <div className="mb-4 grid grid-cols-2 gap-4">
              <Stat label="Avg steps" value={fitness.totals.avgSteps != null ? fitness.totals.avgSteps.toLocaleString("en-US") : null} note={`Synced · last ${Math.min(elapsed, 30)} days`} />
              <Stat label="Workouts" value={String(fitness.totals.workouts)} note={`${fitness.totals.workoutMinutes} min`} />
            </div>
          ) : (
            <p className="mb-4 text-[14px] text-muted">
              <Link href="/health" className="font-medium text-foreground underline underline-offset-4">Connect health data</Link> to see activity alongside your goals.
            </p>
          )}
          {completedGoals.length ? (
            <ul className="flex flex-col gap-2 border-t border-hairline pt-3">
              {completedGoals.map((g) => (
                <li key={g.id} className="flex items-center gap-2 text-[14px]">
                  <Trophy className="size-4 text-gold-ink" aria-hidden />
                  <span className="font-medium">{g.title}</span>
                  <span className="text-muted">· {fmt(g.completed_at!.slice(0, 10), { month: "short", day: "numeric" })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-hairline pt-3 text-[14px] text-muted">No goals completed {rangeLabel} yet. Each one you finish is kept here.</p>
          )}
        </section>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {[
          { href: "/progress/milestones", title: "Milestones", body: "The moments you've kept, and the ones waiting to be saved." },
          { href: "/review", title: "Weekly review", body: "A written look back at your week, with what to adjust." },
          { href: "/progress/reviews", title: "Monthly & annual review", body: "Your month or year in numbers, and your own reflection." },
        ].map((l) => (
          <Link key={l.href} href={l.href} className="flex items-center justify-between gap-3 rounded-panel bg-surface-2/70 p-5 hover:bg-surface-2">
            <span>
              <span className="block font-semibold">{l.title}</span>
              <span className="text-[14px] text-muted">{l.body}</span>
            </span>
            <ArrowUpRight className="size-5 shrink-0 text-muted" aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  );
}
