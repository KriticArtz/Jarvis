import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getGoals, getProgressSince, getTasksBetween } from "@/lib/data/queries";
import { loadActiveDates } from "@/lib/progress/climb";
import { parseAnchor, periodBounds, summarizePeriod, type ReviewPeriod } from "@/lib/progress/period-review";
import { loadSavedMilestones } from "@/lib/progress/saved-milestones";
import { localDate } from "@/lib/time";
import { PageHeader } from "@/components/ui/card";
import { TabLinks } from "@/components/ui/tab-links";
import { ProgressRing } from "@/components/ui/progress-bar";
import { ProgressNav } from "@/components/app/progress-nav";
import { BarChart, Stat } from "@/components/brand/charts";
import { ReflectionForm } from "@/components/progress/reflection-form";

export const metadata: Metadata = { title: "Monthly & annual review" };

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...o, timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/**
 * Monthly and annual reviews: the numbers for one month or year, computed
 * from the user's own records, next to their written reflection on it.
 */
export default async function PeriodReviewPage({ searchParams }: PageProps<"/progress/reviews">) {
  const { supabase, userId, profile } = await requireOnboardedUser();
  const today = localDate(profile.timezone || "UTC");
  const params = await searchParams;
  const period: ReviewPeriod = params.period === "year" ? "year" : "month";
  const bounds = periodBounds(period, parseAnchor(params.start, today), today);
  const last = bounds.end < today ? bounds.end : today;

  const [goals, tasks, dates, saved, reflection] = await Promise.all([
    getGoals(supabase, userId, ["active", "paused", "completed", "archived"]),
    getTasksBetween(supabase, userId, bounds.start, last),
    loadActiveDates(supabase, userId, bounds.start),
    loadSavedMilestones(supabase, userId).catch(() => []),
    supabase
      .from("period_reviews")
      .select("went_well, to_change, focus_next")
      .eq("user_id", userId)
      .eq("period", period)
      .eq("period_start", bounds.start)
      .maybeSingle()
      .then((r) => r.data),
  ]);
  const entries = await getProgressSince(supabase, userId, bounds.start, goals.map((g) => g.id));
  const s = summarizePeriod({ bounds, today, tasks, activeDates: dates, goals, entries });
  const milestones = saved.filter((m) => m.achievedOn >= bounds.start && m.achievedOn <= last);
  const href = (p: ReviewPeriod, start?: string) => `/progress/reviews?period=${p}${start ? `&start=${start}` : ""}`;
  const chart = s.buckets.map((b) => ({
    key: b.key,
    label: period === "year" ? fmt(`${b.key}-01`, { month: "narrow" }) : fmt(b.key, { month: "numeric", day: "numeric" }),
    title: period === "year" ? fmt(`${b.key}-01`, { month: "long" }) : `Week of ${fmt(b.key, { month: "short", day: "numeric" })}`,
    value: b.activeDays,
  }));
  const noun = period === "year" ? "year" : "month";

  return (
    <div className="flex flex-col gap-5">
      <ProgressNav />
      <PageHeader
        title={<>{bounds.label} <em>in review.</em></>}
        subtitle={bounds.current ? `This ${noun} so far, through today.` : `Your ${noun}, from your own records.`}
        action={
          <TabLinks
            label="Review period"
            items={[
              { href: href("month"), label: "Month", active: period === "month" },
              { href: href("year"), label: "Year", active: period === "year" },
            ]}
          />
        }
      />
      <nav aria-label={`Choose a ${noun}`} className="-mt-2 flex items-center gap-1">
        <Link href={href(period, bounds.prevStart)} aria-label={`Previous ${noun}`} className="inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring">
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <span className="type-num min-w-[9ch] text-center text-[14px] font-medium">{bounds.label}</span>
        {bounds.nextStart ? (
          <Link href={href(period, bounds.nextStart)} aria-label={`Next ${noun}`} className="inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring">
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        ) : null}
      </nav>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section aria-labelledby="ft-title" className="flex flex-col items-center justify-center gap-4 rounded-panel bg-surface-raised p-6 text-center shadow-card">
          <h2 id="ft-title" className="type-eyebrow">
            Follow-through
          </h2>
          <ProgressRing value={s.followThrough} size={160} stroke={11} label={`Follow-through in ${bounds.label}`}>
            <span className="flex flex-col items-center">
              <span className="type-display text-[42px] leading-none">{s.followThrough == null ? "–" : `${Math.round(s.followThrough * 100)}%`}</span>
              <span className="mt-1 text-[12px] text-muted">of planned tasks</span>
            </span>
          </ProgressRing>
          <p className="type-num text-[14px] text-muted">{s.planned ? `${s.done} of ${s.planned} tasks done` : `No tasks planned this ${noun}`}</p>
        </section>
        <section aria-labelledby="cons-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="cons-title" className="type-eyebrow mb-4">
            Active days per {period === "year" ? "month" : "week"}
          </h2>
          <BarChart data={chart} caption={`Active days per ${period === "year" ? "month" : "week"} in ${bounds.label}`} highlightLast={bounds.current} />
          <div className="mt-5 grid grid-cols-3 gap-4 border-t border-hairline pt-4">
            <Stat label="Active days" value={String(s.activeDays)} note={`of ${s.days}`} />
            <Stat label="Longest streak" value={String(s.longestStreak)} unit={s.longestStreak === 1 ? "day" : "days"} />
            <Stat label="Goals reached" value={String(s.goalsCompleted.length)} />
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section aria-labelledby="focus-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="focus-title" className="type-eyebrow mb-3">
            Where your effort went
          </h2>
          {s.mostLogged.length ? (
            <ul className="flex flex-col gap-2.5">
              {s.mostLogged.map((g) => (
                <li key={g.id} className="flex items-baseline justify-between gap-3 text-[14px]">
                  <Link href={`/goals/${g.id}`} className="truncate font-medium hover:underline">
                    {g.title}
                  </Link>
                  <span className="type-num shrink-0 text-muted">
                    {g.logs} {g.logs === 1 ? "log" : "logs"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-muted">No goal progress was logged in {bounds.label}.</p>
          )}
        </section>
        <section aria-labelledby="ms-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="ms-title" className="type-eyebrow mb-3">
            Milestones
          </h2>
          {s.goalsCompleted.length || milestones.length ? (
            <ul className="flex flex-col gap-2">
              {s.goalsCompleted.map((g) => (
                <li key={`g-${g.id}`} className="flex items-center gap-2 text-[14px]">
                  <Trophy className="size-4 text-gold-ink" aria-hidden />
                  <span className="font-medium">Completed · {g.title}</span>
                </li>
              ))}
              {milestones.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-[14px]">
                  <span aria-hidden className="size-2 rounded-full bg-brand-gradient" />
                  <span className="font-medium">{m.title}</span>
                  <span className="text-muted">· {fmt(m.achievedOn, { month: "short", day: "numeric" })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-muted">
              No milestones in {bounds.label}.{" "}
              <Link href="/progress/milestones" className="font-medium text-foreground underline underline-offset-4">
                See your trail
              </Link>
            </p>
          )}
        </section>
      </div>

      <section aria-labelledby="reflect-title" className="paper rounded-panel p-5 shadow-card sm:p-7">
        <h2 id="reflect-title" className="type-display mb-1 text-[24px]">
          Your reflection
        </h2>
        <p className="mb-5 text-[14px] text-muted">A few honest lines. Only you can see them.</p>
        <ReflectionForm key={`${period}-${bounds.start}`} period={period} start={bounds.start} label={bounds.label} initial={reflection ?? null} />
      </section>
    </div>
  );
}
