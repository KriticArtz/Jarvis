import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getGoals, getProgressSince, getTasksBetween } from "@/lib/data/queries";
import { describeTarget, summarizeGoalProgress, type GoalProgressSummary } from "@/lib/progress";
import { daysLeft } from "@/lib/progress/milestones";
import { addDays, formatShortDate, localDate } from "@/lib/time";
import { GOAL_TEMPLATES } from "@/lib/goal-options";
import type { Goal } from "@/lib/types/domain";
import { Badge, EmptyState, PageHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TabLinks } from "@/components/ui/tab-links";
import { GoalsToolbar } from "@/components/goals/new-goal-panel";
import { CategoryTile, categoryIcon } from "@/components/goals/category";
import { Mountain } from "@/components/brand/mountain";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Goals" };

const VIEWS = ["active", "completed", "paused", "archived"] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { active: "Active", completed: "Completed", paused: "Paused", archived: "Archived" };

const PACE: Partial<Record<GoalProgressSummary["pace"], { text: string; tone: string }>> = {
  ahead: { text: "Ahead of pace", tone: "text-success" },
  on_track: { text: "On track", tone: "text-success" },
  behind: { text: "Behind pace", tone: "text-warning" },
  done: { text: "Target reached", tone: "text-success" },
};

export default async function GoalsPage({ searchParams }: PageProps<"/goals">) {
  const { supabase, userId, profile } = await requireOnboardedUser();
  const today = localDate(profile.timezone || "UTC");
  const params = await searchParams;
  const [goals, upcoming] = await Promise.all([getGoals(supabase, userId, ["active", "paused", "completed", "archived"]), getTasksBetween(supabase, userId, today, addDays(today, 13))]);
  const progress = await getProgressSince(supabase, userId, "1970-01-01", goals.map((g) => g.id));

  const view: View = VIEWS.includes(params.view as View) ? (params.view as View) : "active";
  const by = (v: View) => goals.filter((g) => g.status === v);
  const shown = by(view);
  const active = by("active");
  const nextTask = new Map<string, { title: string; date: string }>();
  for (const t of upcoming) if (t.goal_id && t.status === "pending" && !nextTask.has(t.goal_id)) nextTask.set(t.goal_id, { title: t.title, date: t.task_date });

  // Ideas: templates in categories the user has no active goal in yet.
  const activeCategories = new Set(active.map((g) => g.category.toLowerCase()));
  const ideas = GOAL_TEMPLATES.filter((t) => !activeCategories.has(t.category)).slice(0, 4);

  const tabs = VIEWS.filter((v) => v === "active" || v === "completed" || by(v).length).map((v) => ({
    href: v === "active" ? "/goals" : `/goals?view=${v}`,
    label: (
      <>
        {VIEW_LABEL[v]} <span className="type-num opacity-70">{by(v).length}</span>
      </>
    ),
    active: v === view,
  }));

  return (
    <>
      <PageHeader title="Goals" subtitle="What you're climbing toward, in order of importance." />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <TabLinks label="Goal status" items={tabs} />
      </div>
      {view === "active" ? <GoalsToolbar activeGoals={active} startOpen={params.new === "1" || goals.length === 0} /> : null}

      {shown.length === 0 ? (
        view === "completed" ? (
          <section className="vista">
            <Mountain id="goals-empty" />
            <div className="flex min-h-[220px] flex-col justify-end p-6">
              <p className="type-display text-[26px] leading-tight">Your first summit is ahead.</p>
              <p className="mt-1 max-w-[40ch] text-[14px] text-muted">Goals you complete are kept here, as a record of how far you&apos;ve come.</p>
            </div>
          </section>
        ) : (
          <EmptyState title={`No ${VIEW_LABEL[view].toLowerCase()} goals`} body={view === "active" ? "Add your first goal above: recurring (like working out 4× a week) or one-time (like saving $300)." : undefined} />
        )
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((g, i) => (
            <li key={g.id}>
              <GoalCard goal={g} rank={view === "active" ? i + 1 : null} s={summarizeGoalProgress(g, progress, today)} today={today} next={nextTask.get(g.id) ?? null} />
            </li>
          ))}
        </ul>
      )}

      {view === "active" && ideas.length && goals.length ? (
        <section aria-labelledby="ideas-title" className="mt-10">
          <h2 id="ideas-title" className="type-eyebrow mb-3">
            Ideas for a balanced climb
          </h2>
          <ul className="flex flex-wrap gap-2">
            {ideas.map((t) => (
              <li key={t.label}>
                <Link href="/goals?new=1" scroll={false} className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-raised px-4 text-[14px] font-medium shadow-card hover:bg-surface-2">
                  <IdeaIcon category={t.category} />
                  {t.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function GoalCard({ goal, rank, s, today, next }: { goal: Goal; rank: number | null; s: GoalProgressSummary; today: string; next: { title: string; date: string } | null }) {
  const pace = goal.status === "active" ? PACE[s.pace] : null;
  const left = goal.goal_type === "one_time" && goal.status === "active" ? daysLeft(goal, today) : null;
  const pct = s.ratio != null ? Math.round(s.ratio * 100) : null;
  return (
    <Link
      href={`/goals/${goal.id}`}
      className="group flex h-full flex-col gap-4 rounded-panel bg-surface-raised p-5 shadow-card transition-[transform,box-shadow] duration-(--dur-3) ease-soft hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
    >
      <div className="flex items-start gap-3.5">
        <CategoryTile category={goal.category} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {rank ? <span className="type-num text-[12px] font-semibold text-gold-ink">#{rank}</span> : null}
            <span className="truncate text-[12px] font-medium capitalize text-muted">{goal.category}</span>
            {goal.priority === "high" && goal.status === "active" ? <Badge tone="accent">High priority</Badge> : null}
          </div>
          <p className="type-display mt-0.5 text-[22px] leading-tight">{goal.title}</p>
          <p className="mt-0.5 text-[13px] text-muted">{describeTarget(goal) || "No target set"}</p>
        </div>
        <ChevronRight className="mt-1 size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
      {goal.status === "active" ? (
        <div>
          {pct != null ? (
            <div className="flex items-center gap-3">
              <ProgressBar value={s.ratio} label={`${goal.title} progress`} tone={s.pace === "behind" ? "warning" : s.pace === "done" ? "success" : "accent"} />
              <span className="type-num w-10 shrink-0 text-right text-[13px] font-semibold">{pct}%</span>
            </div>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12.5px]">
            <span className="type-num text-muted">{s.label}</span>
            {pace ? <span className={cn("font-medium", pace.tone)}>{pace.text}</span> : null}
            {left != null ? <span className={cn("font-medium", left < 0 ? "text-danger" : "text-muted")}>{left < 0 ? `${-left} days overdue` : left === 0 ? "Due today" : `${left} days left`}</span> : null}
          </div>
        </div>
      ) : goal.status === "completed" && goal.completed_at ? (
        <p className="text-[13px] font-medium text-success">Completed {formatShortDate(goal.completed_at.slice(0, 10))}</p>
      ) : null}
      {goal.status === "active" ? (
        <p className="mt-auto flex items-center gap-2 border-t border-hairline pt-3 text-[13px] text-muted">
          <CalendarClock className="size-4 shrink-0 text-accent" aria-hidden />
          {next ? (
            <span className="truncate">
              Next: <span className="font-medium text-foreground">{next.title}</span> · {next.date === today ? "today" : formatShortDate(next.date)}
            </span>
          ) : (
            <span>Nothing planned for this goal yet</span>
          )}
        </p>
      ) : null}
    </Link>
  );
}

function IdeaIcon({ category }: { category: string }) {
  const Icon = categoryIcon(category);
  return <Icon className="size-4 text-gold-ink" aria-hidden />;
}
