import type { Metadata } from "next";
import { HealthExplorer } from "@/components/health/explorer";
import Link from "next/link";
import { Activity, Bed, Dumbbell, Flame, Footprints, HeartPulse, PenLine, Plus, Route } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getGoals, getProgressSince } from "@/lib/data/queries";
import { getConnections } from "@/lib/integrations/connections";
import { fitnessConnectionState } from "@/lib/integrations/fitness/status";
import { loadFitnessSummary } from "@/lib/integrations/fitness/store";
import { loadActiveDates } from "@/lib/progress/climb";
import { correlate, type Correlation } from "@/lib/health/correlation";
import { average, combineDays, loadHealthEntries, type Sourced } from "@/lib/health/entries";
import { integrationCatalog } from "@/lib/integrations/catalog";
import { serverCapabilities } from "@/lib/integrations/capabilities";
import { summarizeGoalProgress } from "@/lib/progress";
import { addDays, isoWeekday, localDate } from "@/lib/time";
import { HealthSettings, type FitnessState } from "@/components/settings/health";
import { BarChart, Stat, type BarDatum } from "@/components/brand/charts";
import { ProgressRing, ProgressBar } from "@/components/ui/progress-bar";
import { Badge, PageHeader } from "@/components/ui/card";
import { HealthLogForm } from "@/components/health/log-form";
import { HealthEntryList } from "@/components/health/entry-list";
import { NativeHealthLink } from "@/components/health/native-health-link";
import { IntegrationList } from "@/components/brand/integration-list";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Health" };

const DAYS = 14;
const HEALTH_CATEGORIES = new Set(["fitness", "health", "sleep", "nutrition", "wellness"]);
const DOW = ["M", "T", "W", "T", "F", "S", "S"];
const fmtDay = (d: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const WORKOUT_LABEL: Record<string, string> = { walking: "Walk", running: "Run", cycling: "Ride", swimming: "Swim", strength: "Strength", hiit: "HIIT", yoga: "Yoga", other: "Workout" };

/**
 * Health: activity, sleep and recovery. Synced numbers come from Apple Health
 * or Health Connect (through the phone app); anyone can also log sleep,
 * activity and recovery by hand. Every number says where it came from, synced
 * values win for a day, and nothing is estimated or filled in.
 */
export default async function HealthPage() {
  const { supabase, userId, profile, isDemo } = await requireOnboardedUser();
  const tz = profile.timezone || "UTC";
  const today = localDate(tz);
  const since = addDays(today, -(DAYS - 1));
  const [summary, connections, goals, active, entries] = await Promise.all([
    loadFitnessSummary(supabase, userId, { tz, today, days: DAYS }).catch(() => null),
    getConnections(supabase, userId),
    getGoals(supabase, userId, ["active"]),
    loadActiveDates(supabase, userId, since),
    loadHealthEntries(supabase, userId, addDays(today, -60)).catch(() => null),
  ]);
  const healthGoals = goals.filter((g) => HEALTH_CATEGORIES.has(g.category.toLowerCase()));
  const progress = healthGoals.length ? await getProgressSince(supabase, userId, "1970-01-01", healthGoals.map((g) => g.id)) : [];

  const sources: FitnessState[] = (["apple_health", "health_connect"] as const).map((provider) => {
    const c = connections.find((x) => x.provider === provider);
    const { state, issue } = fitnessConnectionState(c ? { status: c.status, last_synced_at: c.lastSyncedAt, last_error: c.lastError, created_at: c.connectedAt } : null);
    const lastSynced = c?.lastSyncedAt ? new Date(c.lastSyncedAt).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;
    return { provider, state, issue, lastSynced };
  });
  const live = Object.fromEntries(
    sources.map((s) => [s.provider, s.state === "connected" || s.state === "syncing" ? "connected" : s.state === "needs_attention" ? "needs_attention" : null] as const),
  );
  const moreSources = integrationCatalog(serverCapabilities()).filter((i) => i.area === "health" && i.key !== "apple_health" && i.key !== "health_connect");

  const range = Array.from({ length: DAYS }, (_, i) => addDays(today, i - (DAYS - 1)));
  const days = combineDays(range, summary?.days ?? [], entries ?? []);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const series = (pick: (d: (typeof days)[number]) => number | null): BarDatum[] =>
    range.map((d) => ({ key: d, label: DOW[isoWeekday(d) - 1], title: fmtDay(d), value: pick(byDate.get(d)!) }));
  const todayRow = byDate.get(today)!;
  const lastSleepDay = [...days].reverse().find((d) => d.sleepHours != null) ?? null;
  const avgSleep = average(days.map((d) => d.sleepHours?.value));
  const avgSteps = average(days.filter((d) => d.date !== today).map((d) => d.steps?.value));
  const avgEnergy = average(days.map((d) => d.energy));
  const avgStress = average(days.map((d) => d.stress));
  const activeSet = new Set(active);
  const corrDays = days.map((d) => ({ date: d.date, steps: d.steps?.value ?? null, sleepHours: d.sleepHours?.value ?? null }));
  const correlations = [correlate(corrDays, activeSet, "sleep"), correlate(corrDays, activeSet, "steps")].filter(Boolean) as Correlation[];
  const connected = sources.filter((s) => s.state === "connected" || s.state === "syncing");
  const hasAny = days.some((d) => d.sleepHours || d.steps || d.activeMinutes != null || d.energy != null);
  const anyManual = days.some((d) => d.sleepHours?.source === "manual" || d.steps?.source === "manual");
  const sourceLine = [summary ? `Synced from ${summary.sources.join(" and ")}` : null, anyManual || (entries?.length ?? 0) > 0 ? "logged by you" : null].filter(Boolean).join(", ");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={<>Your <em>health.</em></>}
        subtitle={hasAny ? `${sourceLine.charAt(0).toUpperCase()}${sourceLine.slice(1)} · last ${DAYS} days` : "Sleep, activity and recovery, alongside your goals."}
        action={
          <div className="flex items-center gap-2">
            {connected.length ? <Badge tone="success">Device connected</Badge> : <Badge>No device connected</Badge>}
            <a href="#log" className={buttonClass("primary", "sm")}>
              <Plus className="size-4" aria-hidden /> Log
            </a>
          </div>
        }
      />

      <section aria-labelledby="today-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
        <h2 id="today-title" className="type-eyebrow mb-5">
          Today
        </h2>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
          <ProgressRing
            value={todayRow.steps && avgSteps ? Math.min(1, todayRow.steps.value / avgSteps) : null}
            size={150}
            stroke={10}
            label="Steps today compared with your average"
          >
            <span className="flex flex-col items-center">
              <span className="type-display text-[34px] leading-none">{todayRow.steps ? todayRow.steps.value.toLocaleString("en-US") : "–"}</span>
              <span className="mt-1 text-[12px] text-muted">steps</span>
            </span>
          </ProgressRing>
          <div className="grid flex-1 grid-cols-2 gap-5 sm:grid-cols-4">
            <SourcedStat icon={Bed} label="Last sleep" value={lastSleepDay?.sleepHours ? `${lastSleepDay.sleepHours.value}` : null} unit="h" source={lastSleepDay?.sleepHours ?? null} note={lastSleepDay && lastSleepDay.date !== today ? fmtDay(lastSleepDay.date) : undefined} />
            <SourcedStat icon={Footprints} label="Steps" value={todayRow.steps ? todayRow.steps.value.toLocaleString("en-US") : null} source={todayRow.steps} note={avgSteps != null ? `avg ${Math.round(avgSteps).toLocaleString("en-US")}` : undefined} />
            <SourcedStat icon={Activity} label="Active minutes" value={todayRow.activeMinutes != null ? String(todayRow.activeMinutes) : null} unit="min" source={todayRow.activeMinutes != null ? { value: todayRow.activeMinutes, source: "manual" } : null} />
            <SourcedStat icon={HeartPulse} label="Energy" value={todayRow.energy != null ? `${todayRow.energy}/5` : null} source={todayRow.energy != null ? { value: todayRow.energy, source: "manual" } : null} />
          </div>
        </div>
        <p className="mt-4 text-[12.5px] text-muted">
          {hasAny
            ? `The ring compares today's steps with your own ${DAYS}-day average, not a preset target.`
            : "Nothing here yet. Log last night's sleep or today's activity below, or connect a device in the phone app."}
        </p>
      </section>

      {hasAny ? <HealthExplorer days={days} today={today} simulated={isDemo} /> : null}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section aria-labelledby="sleep-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="sleep-title" className="type-eyebrow flex items-center gap-2">
              <Bed className="size-4 text-gold-ink" aria-hidden /> Sleep
            </h2>
            <span className="type-num text-[13px] text-muted">{avgSleep != null ? `avg ${avgSleep.toFixed(1)} h` : "No sleep data"}</span>
          </div>
          <BarChart data={series((d) => d.sleepHours?.value ?? null)} caption={`Hours of sleep, last ${DAYS} days`} format={(v) => `${v} h`} />
        </section>
        <section aria-labelledby="steps-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="steps-title" className="type-eyebrow flex items-center gap-2">
              <Footprints className="size-4 text-gold-ink" aria-hidden /> Steps
            </h2>
            <span className="type-num text-[13px] text-muted">{avgSteps != null ? `avg ${Math.round(avgSteps).toLocaleString("en-US")}` : "No step data"}</span>
          </div>
          <BarChart data={series((d) => d.steps?.value ?? null)} caption={`Steps, last ${DAYS} days`} />
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section aria-labelledby="recovery-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="recovery-title" className="type-eyebrow flex items-center gap-2">
              <HeartPulse className="size-4 text-gold-ink" aria-hidden /> Recovery
            </h2>
            <SourceTag label="Logged by you" manual />
          </div>
          {avgEnergy != null || avgStress != null ? (
            <>
              <BarChart data={series((d) => d.energy)} caption={`Energy (1 to 5), last ${DAYS} days`} height={90} format={(v) => `${v}/5`} />
              <div className="mt-4 grid grid-cols-2 gap-5">
                <Stat label="Avg energy" value={avgEnergy != null ? avgEnergy.toFixed(1) : null} unit="/ 5" />
                <Stat label="Avg stress" value={avgStress != null ? avgStress.toFixed(1) : null} unit="/ 5" />
              </div>
            </>
          ) : (
            <p className="text-[14px] text-muted">A quick recovery check-in (energy, stress, soreness) builds a picture of how rested you are. Devices don&apos;t report this, so it comes from you.</p>
          )}
        </section>
        <section aria-labelledby="corr-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="corr-title" className="type-eyebrow mb-3 flex items-center gap-2">
            <Flame className="size-4 text-gold-ink" aria-hidden /> Habits and your body
          </h2>
          {correlations.length ? (
            <ul className="flex flex-col gap-3 text-[14.5px] leading-snug">
              {correlations.map((c) => (
                <li key={c.metric}>
                  On days you followed through on your plan, you{" "}
                  {c.metric === "sleep" ? (
                    <>
                      slept <strong>{c.activeAvg.toFixed(1)} h</strong> on average, versus {c.restAvg.toFixed(1)} h on other days.
                    </>
                  ) : (
                    <>
                      walked <strong>{Math.round(c.activeAvg).toLocaleString("en-US")}</strong> steps on average, versus {Math.round(c.restAvg).toLocaleString("en-US")} on other days.
                    </>
                  )}
                  <span className="mt-0.5 block text-[12px] text-muted">
                    {c.activeDays} active days vs {c.restDays} other days. A pattern, not proof of cause.
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-muted">Patterns appear here once there are at least 3 days with sleep or steps where you finished tasks, and 3 where you didn&apos;t.</p>
          )}
        </section>
      </div>

      {summary?.workouts.length ? (
        <section aria-labelledby="workouts-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="workouts-title" className="type-eyebrow flex items-center gap-2">
              <Dumbbell className="size-4 text-gold-ink" aria-hidden /> Recent workouts
            </h2>
            <SourceTag label={summary.sources.join(" · ")} />
          </div>
          <ul className="grid gap-x-8 divide-y divide-hairline sm:grid-cols-2 sm:divide-y-0">
            {[...summary.workouts].reverse().slice(0, 8).map((w, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2.5 text-[14px] sm:border-b sm:border-hairline">
                <span className="font-medium">{WORKOUT_LABEL[w.type] ?? "Workout"}</span>
                <span className="type-num text-muted">
                  {fmtDay(w.date)} · {w.minutes} min{w.distanceKm ? ` · ${w.distanceKm} km` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div id="log" className="grid scroll-mt-24 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-labelledby="log-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="log-title" className="type-eyebrow">
              Log by hand
            </h2>
            <SourceTag label="Logged by you" manual />
          </div>
          {entries ? (
            <HealthLogForm today={today} minDate={addDays(today, -366)} />
          ) : (
            <p className="text-[14px] text-danger">Manual logging isn&apos;t available right now. Please try again shortly.</p>
          )}
        </section>
        <section aria-labelledby="entries-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="entries-title" className="type-eyebrow mb-3">
            Your recent entries
          </h2>
          {entries ? <HealthEntryList entries={entries.slice(0, 12)} /> : <p className="text-[14px] text-danger">Couldn&apos;t load your entries.</p>}
        </section>
      </div>

      <section aria-labelledby="health-goals" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="health-goals" className="type-eyebrow">
            Health goals
          </h2>
          <SourceTag label="Logged by you" manual />
        </div>
        {healthGoals.length ? (
          <ul className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {healthGoals.map((g) => {
              const s = summarizeGoalProgress(g, progress, today);
              return (
                <li key={g.id}>
                  <Link href={`/goals/${g.id}`} className="flex items-baseline justify-between gap-3 hover:underline">
                    <span className="font-medium">{g.title}</span>
                    <span className="type-num text-[13px] text-muted">{s.label}</span>
                  </Link>
                  {s.ratio != null ? <ProgressBar className="mt-2" value={s.ratio} label={`${g.title} progress`} tone={s.pace === "behind" ? "warning" : "accent"} /> : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[14px] text-muted">
            No fitness or health goals yet. <Link href="/goals?new=1" className="font-medium text-foreground underline underline-offset-4">Add one</Link> to track it alongside your health data.
          </p>
        )}
      </section>

      <section id="connections" aria-labelledby="sources-title" className="scroll-mt-24 rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
        <NativeHealthLink />
        <HealthSettings sources={sources} isDemo={isDemo} />
        <h3 id="sources-title" className="type-eyebrow mb-3 mt-6">
          More sources
        </h3>
        <IntegrationList items={moreSources} live={live} />
      </section>
    </div>
  );
}

function SourcedStat({
  icon: Icon,
  label,
  value,
  unit,
  note,
  source,
}: {
  icon: typeof Bed;
  label: string;
  value: string | null;
  unit?: string;
  note?: string;
  source: Sourced<number> | null;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-1.5 text-[12px] font-medium text-muted">
        <Icon className="size-3.5 text-gold-ink" aria-hidden /> {label}
      </span>
      <span className="type-display text-[26px] leading-none">
        {value ?? "–"}
        {value && unit ? <span className="ml-1 font-sans text-[13px] text-muted">{unit}</span> : null}
      </span>
      <span className="text-[11.5px] text-subtle">{value ? [source?.source === "manual" ? "Logged by you" : "Synced", note].filter(Boolean).join(" · ") : "Not logged"}</span>
    </div>
  );
}

function SourceTag({ label, manual = false }: { label: string; manual?: boolean }) {
  const Icon = manual ? PenLine : Route;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-[11.5px] font-medium text-muted">
      <Icon className="size-3.5" aria-hidden />
      {manual ? label : `Synced · ${label}`}
    </span>
  );
}
