import type { Metadata } from "next";
import { Flag, Mountain as MountainIcon, Target } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getGoals, getProgressSince } from "@/lib/data/queries";
import { computeClimb, loadActiveDates, STREAK_LOOKBACK_DAYS } from "@/lib/progress/climb";
import { loadSavedMilestones, milestoneCandidates } from "@/lib/progress/saved-milestones";
import { addDays, localDate } from "@/lib/time";
import { PageHeader } from "@/components/ui/card";
import { ProgressNav } from "@/components/app/progress-nav";
import { Mountain } from "@/components/brand/mountain";
import { MilestoneTimeline, PersonalMilestoneForm, SaveCandidate } from "@/components/progress/milestone-forms";

export const metadata: Metadata = { title: "Milestones" };

/**
 * Milestones: the moments the user chose to keep, as a trail, plus what
 * they've reached and haven't saved yet (from real progress only), and a
 * place to write down a personal one.
 */
export default async function MilestonesPage() {
  const { supabase, userId, profile } = await requireOnboardedUser();
  const today = localDate(profile.timezone || "UTC");
  const [goals, dates, saved] = await Promise.all([
    getGoals(supabase, userId, ["active", "paused", "completed"]),
    loadActiveDates(supabase, userId, addDays(today, -STREAK_LOOKBACK_DAYS)),
    loadSavedMilestones(supabase, userId).catch(() => null),
  ]);
  const entries = await getProgressSince(supabase, userId, "1970-01-01", goals.map((g) => g.id));
  const climb = computeClimb(dates, today);
  const candidates = saved ? milestoneCandidates({ goals, entries, climb, today, saved }) : [];
  const goalTitle = new Map(goals.map((g) => [g.id, g.title]));

  return (
    <div className="flex flex-col gap-5">
      <ProgressNav />
      <PageHeader title={<>Your <em>milestones.</em></>} subtitle="The moments worth keeping on the way up." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-labelledby="trail-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 id="trail-title" className="type-eyebrow">
              Your trail{saved?.length ? ` · ${saved.length}` : ""}
            </h2>
            <PersonalMilestoneForm today={today} goals={goals.filter((g) => g.status !== "completed").map((g) => ({ id: g.id, title: g.title }))} />
          </div>
          {saved === null ? (
            <p className="text-[14px] text-danger">Your saved milestones couldn&apos;t be loaded. Please try again shortly.</p>
          ) : saved.length ? (
            <MilestoneTimeline
              items={saved.map((m) => ({ id: m.id, title: m.title, note: m.note, kind: m.kind, date: m.achievedOn, goal: m.goalId ? (goalTitle.get(m.goalId) ?? null) : null }))}
            />
          ) : (
            <div className="vista">
              <Mountain id="milestones-empty" altitude={climb.altitude} />
              <div className="flex min-h-[220px] flex-col justify-end gap-2 p-6">
                <Flag className="size-6 text-gold-ink" aria-hidden />
                <p className="type-display max-w-[24ch] text-[26px] leading-tight">Nothing saved yet.</p>
                <p className="max-w-[46ch] text-[14px] text-muted">Save a milestone when you reach it, or write down a personal one. They stay here, with the date and a note for future you.</p>
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="reached-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="reached-title" className="type-eyebrow mb-1">
            Reached, not saved
          </h2>
          <p className="mb-4 text-[13px] text-muted">From your real progress: goal marks, mountain stages and streaks.</p>
          {candidates.length ? (
            <ul className="flex flex-col divide-y divide-hairline">
              {candidates.map((c) => {
                const Icon = c.kind === "goal" ? Target : MountainIcon;
                return (
                  <li key={`${c.kind}|${c.title}`} className="flex items-center gap-3 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-ink">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-medium leading-snug">{c.title}</p>
                      <p className="text-[12.5px] text-muted">{c.detail}</p>
                    </div>
                    <SaveCandidate kind={c.kind} title={c.title} goalId={c.goalId} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[14px] text-muted">
              Nothing waiting. Reach a quarter of a goal, a new stage on the mountain, or a 7-day streak, and it will appear here to save.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
