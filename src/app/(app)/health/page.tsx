import type { Metadata } from "next";
import Link from "next/link";
import { Bed, Dumbbell, Flame, Footprints, PenLine, Route, Smartphone } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getGoals, getProgressSince } from "@/lib/data/queries";
import { getConnections } from "@/lib/integrations/connections";
import { fitnessConnectionState } from "@/lib/integrations/fitness/status";
import { loadFitnessSummary } from "@/lib/integrations/fitness/store";
import { loadActiveDates } from "@/lib/progress/climb";
import { correlate, type Correlation } from "@/lib/health/correlation";
import { summarizeGoalProgress } from "@/lib/progress";
import { addDays, isoWeekday, localDate } from "@/lib/time";
import { HealthSettings, type FitnessState } from "@/components/settings/health";
import { BarChart, Stat, type BarDatum } from "@/components/brand/charts";
import { ProgressRing, ProgressBar } from "@/components/ui/progress-bar";
import { Badge, PageHeader } from "@/components/ui/card";
import { Mountain } from "@/components/brand/mountain";

export const metadata: Metadata = { title: "Health" };

const DAYS = 14;
const HEALTH_CATEGORIES = new Set(["fitness", "health", "sleep", "nutrition", "wellness"]);
const DOW = ["M", "T", "W", "T", "F", "S", "S"];
const fmtDay = (d: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const WORKOUT_LABEL: Record<string, string> = { walking: "Walk", running: "Run", cycling: "Ride", swimming: "Swim", strength: "Strength", hiit: "HIIT", yoga: "Yoga", other: "Workout" };

/**
 * Health: activity, sleep and workouts synced from Apple Health or Health
 * Connect (through the phone app), next to the health goals the user logs
 * by hand. Synced and hand-logged numbers are labelled as such; nothing is
 * estimated or filled in.
 */
export default async function HealthPage() {
  const { supabase, userId, profile, isDemo } = await requireOnboardedUser();
  const tz = profile.timezone || "UTC";
  const today = localDate(tz);
  const [summary, connections, goals, active] = await Promise.all([
    loadFitnessSummary(supabase, userId, { tz, today, days: DAYS }).catch(() => null),
    getConnections(supabase, userId),
    getGoals(supabase, userId, ["active"]),
    loadActiveDates(supabase, userId, addDays(today, -(DAYS - 1))),
  ]);
  const healthGoals = goals.filter((g) => HEALTH_CATEGORIES.has(g.category.toLowerCase()));
  const progress = healthGoals.length ? await getProgressSince(supabase, userId, "1970-01-01", healthGoals.map((g) => g.id)) : [];

  const sources: FitnessState[] = (["apple_health", "health_connect"] as const).map((provider) => {
    const c = connections.find((x) => x.provider === provider);
    const { state, issue } = fitnessConnectionState(c ? { status: c.status, last_synced_at: c.lastSyncedAt, last_error: c.lastError, created_at: c.connectedAt } : null);
    const lastSynced = c?.lastSyncedAt ? new Date(c.lastSyncedAt).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;
    return { provider, state, issue, lastSynced };
  });

  const range = Array.from({ length: DAYS }, (_, i) => addDays(today, i - (DAYS - 1)));
  const byDate = new Map((summary?.days ?? []).map((d) => [d.date, d]));
  const series = (pick: (d: NonNullable<ReturnType<typeof byDate.get>>) => number | null): BarDatum[] =>
    range.map((d) => ({ key: d, label: DOW[isoWeekday(d) - 1], title: fmtDay(d), value: byDate.has(d) ? pick(byDate.get(d)!) : null }));
  const todayRow = byDate.get(today) ?? null;
  const lastSleep = [...(summary?.days ?? [])].reverse().find((d) => d.sleepHours != null) ?? null;
  const sleepDays = (summary?.days ?? []).filter((d) => d.sleepHours != null);
  const avgSleep = sleepDays.length ? sleepDays.reduce((a, d) => a + (d.sleepHours as number), 0) / sleepDays.length : null;
  const avgSteps = summary?.totals.avgSteps ?? null;
  const activeSet = new Set(active);
  const correlations = summary ? ([correlate(summary.days, activeSet, "sleep"), correlate(summary.days, activeSet, "steps")].filter(Boolean) as Correlation[]) : [];
  const connected = sources.filter((s) => s.state === "connected" || s.state === "syncing");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Health"
        subtitle={summary ? `Synced from ${summary.sources.join(" and ")} · last ${DAYS} days` : "Activity, sleep and recovery, alongside your goals."}
        action={summary ? <Badge tone="success">Connected</Badge> : null}
      />

      {summary ? (
        <>
          <section aria-labelledby="activity-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="activity-title" className="type-eyebrow">
                Activity today
              </h2>
              <SourceTag label={summary.sources.join(" · ")} />
            </div>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <ProgressRing value={todayRow?.steps != null && avgSteps ? Math.min(1, todayRow.steps / avgSteps) : null} size={150} stroke={10} label="Steps today compared with your average">
                <span className="flex flex-col items-center">
                  <span className="type-display text-[34px] leading-none">{todayRow?.steps != null ? todayRow.steps.toLocaleString("en-US") : "–"}</span>
                  <span className="mt-1 text-[12px] text-muted">steps</span>
                </span>
              </ProgressRing>
              <div className="grid flex-1 grid-cols-2 gap-5">
                <Stat label="Active energy" value={todayRow?.activeCaloriesKcal != null ? Math.round(todayRow.activeCaloriesKcal).toLocaleString("en-US") : null} unit="kcal" />
                <Stat label="Distance" value={todayRow?.distanceKm != null ? String(todayRow.distanceKm) : null} unit="km" />
                <Stat label="Avg steps" value={avgSteps != null ? avgSteps.toLocaleString("en-US") : null} note={`Last ${DAYS} days`} />
                <Stat label="Workouts" value={String(summary.totals.workouts)} note={`${summary.totals.workoutMinutes} min in ${DAYS} days`} />
              </div>
            </div>
            {!todayRow ? <p className="mt-4 text-[13px] text-muted">Nothing synced for today yet. Open the Arovenna app on your phone to sync.</p> : null}
            <p className="mt-3 text-[12.5px] text-muted">The ring compares today with your own {DAYS}-day average, not a preset target.</p>
          </section>

          <div className="grid gap-5 md:grid-cols-2">
            <section aria-labelledby="steps-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
              <h2 id="steps-title" className="type-eyebrow mb-4 flex items-center gap-2">
                <Footprints className="size-4 text-gold-ink" aria-hidden /> Steps
              </h2>
              <BarChart data={series((d) => d.steps)} caption={`Steps, last ${DAYS} days`} />
            </section>
            <section aria-labelledby="sleep-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <h2 id="sleep-title" className="type-eyebrow flex items-center gap-2">
                  <Bed className="size-4 text-gold-ink" aria-hidden /> Sleep
                </h2>
                <span className="type-num text-[13px] text-muted">
                  {lastSleep ? `Last: ${lastSleep.sleepHours} h` : "No sleep data"}
                  {avgSleep != null ? ` · avg ${avgSleep.toFixed(1)} h` : ""}
                </span>
              </div>
              <BarChart data={series((d) => d.sleepHours)} caption={`Hours of sleep, last ${DAYS} days`} format={(v) => `${v} h`} />
            </section>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <section aria-labelledby="workouts-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
              <h2 id="workouts-title" className="type-eyebrow mb-3 flex items-center gap-2">
                <Dumbbell className="size-4 text-gold-ink" aria-hidden /> Recent workouts
              </h2>
              {summary.workouts.length ? (
                <ul className="divide-y divide-hairline">
                  {[...summary.workouts].reverse().slice(0, 6).map((w, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                      <span className="font-medium">{WORKOUT_LABEL[w.type] ?? "Workout"}</span>
                      <span className="type-num text-muted">
                        {fmtDay(w.date)} · {w.minutes} min{w.distanceKm ? ` · ${w.distanceKm} km` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[14px] text-muted">No workouts synced in the last {DAYS} days.</p>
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
                <p className="text-[14px] text-muted">Patterns appear here once there are at least 3 synced days with finished tasks and 3 without.</p>
              )}
            </section>
          </div>
        </>
      ) : (
        <section className="vista">
          <Mountain id="health-empty" />
          <div className="flex min-h-[240px] flex-col justify-end gap-2 p-6">
            <Smartphone className="size-6 text-gold-ink" aria-hidden />
            <p className="type-display max-w-[22ch] text-[28px] leading-tight">Bring your activity and sleep into the climb.</p>
            <p className="max-w-[50ch] text-[14px] text-muted">
              Apple Health and Health Connect are read by the Arovenna app on your phone, then synced here. Nothing is shown until real data arrives.
            </p>
          </div>
        </section>
      )}

      <section aria-labelledby="health-goals" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="health-goals" className="type-eyebrow">
            Health goals
          </h2>
          <SourceTag label="Logged by you" manual />
        </div>
        {healthGoals.length ? (
          <ul className="flex flex-col gap-4">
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
            No fitness or health goals yet. <Link href="/goals?new=1" className="font-medium text-foreground underline underline-offset-4">Add one</Link> to track it by hand alongside your synced data.
          </p>
        )}
      </section>

      <section id="connections" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
        <HealthSettings sources={sources} isDemo={isDemo} />
        {connected.length === 0 ? <p className="mt-3 text-[12.5px] text-muted">Samsung Health data reaches Arovenna through Health Connect on Android.</p> : null}
      </section>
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
