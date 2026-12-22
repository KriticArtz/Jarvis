import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { resolvePersonalization } from "@/lib/personalization";
import { requireOnboardedUser } from "@/lib/auth";
import { deleteProgress } from "@/lib/actions/goals";
import { getGoal, getProgressSince, getTasksBetween } from "@/lib/data/queries";
import { describeTarget, formatAmount, summarizeGoalProgress } from "@/lib/progress";
import { addDays, formatShortDate, formatTime12, localDate } from "@/lib/time";
import { daysLeft, goalMilestones } from "@/lib/progress/milestones";
import { CategoryTile } from "@/components/goals/category";
import { ProgressRing } from "@/components/ui/progress-bar";
import { AddTaskForm } from "@/components/dashboard/add-task-form";
import { Check, CalendarPlus } from "lucide-react";
import { cn } from "@/lib/cn";
import { uuid } from "@/lib/validation/schemas";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { LogProgressForm } from "@/components/goals/log-progress-form";
import { DeleteProgressButton, GoalStatusActions } from "@/components/goals/goal-actions";
import { EditGoal } from "@/components/goals/edit-goal";

export const metadata: Metadata = { title: "Goal" };

const SOURCE_LABEL = { manual: "Logged", task: "From task", check_in: "Check-in", sms: "By text", assistant: null } as const;

export default async function GoalDetailPage({ params }: PageProps<"/goals/[id]">) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase, userId, profile } = await requireOnboardedUser();
  const goal = await getGoal(supabase, userId, id);
  if (!goal) notFound();

  const today = localDate(profile.timezone || "UTC");
  const [entries, upcoming] = await Promise.all([
    getProgressSince(supabase, userId, "1970-01-01", [goal.id]),
    getTasksBetween(supabase, userId, today, addDays(today, 30)),
  ]);
  const planned = upcoming.filter((t) => t.goal_id === goal.id && t.status === "pending").slice(0, 6);
  const milestones = goalMilestones(goal, entries, today);
  const left = goal.goal_type === "one_time" ? daysLeft(goal, today) : null;
  const s = summarizeGoalProgress(goal, entries, today);
  const unit = goal.target_unit ?? "times";
  const { assistantName } = resolvePersonalization(profile);

  return (
    <div className="flex flex-col gap-5">
      <Link href="/goals" className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
        <ArrowLeft className="size-4" /> Goals
      </Link>
      <header className="flex items-start gap-4">
        <CategoryTile category={goal.category} className="size-14" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="type-display text-[34px] leading-tight sm:text-[40px]">{goal.title}</h1>
            {goal.status !== "active" ? <Badge tone={goal.status === "completed" ? "success" : "neutral"} className="capitalize">{goal.status}</Badge> : null}
          </div>
          <p className="mt-1 text-muted">
            <span className="capitalize">{goal.category}</span> · {goal.priority} priority · {describeTarget(goal) || "No target"}
            {left != null && goal.status === "active" ? ` · ${left < 0 ? `${-left} days overdue` : `${left} days left`}` : ""}
          </p>
          {goal.description ? <p className="mt-3 leading-relaxed">{goal.description}</p> : null}
        </div>
      </header>

      <Card>
        <div className="flex items-center gap-5">
          <ProgressRing value={s.ratio} size={96} stroke={7} label={`${goal.title} progress`} tone={s.pace === "behind" ? "warning" : "accent"}>
            <span className="type-display text-[24px]">{s.ratio != null ? `${Math.round(s.ratio * 100)}%` : "–"}</span>
          </ProgressRing>
          <div className="min-w-0">
            <p className="type-eyebrow">{goal.goal_type === "recurring" ? "This period" : "Progress"}</p>
            <p className="type-num mt-1 text-[17px] font-semibold">{s.label}</p>
            {s.pace === "behind" ? <p className="mt-0.5 text-[13px] font-medium text-warning">Behind pace for this period</p> : s.pace === "ahead" || s.pace === "on_track" ? <p className="mt-0.5 text-[13px] font-medium text-success">On pace</p> : null}
          </div>
        </div>
        {goal.status === "active" ? (
          <div className="mt-5 border-t border-hairline pt-4">
            <p className="mb-2 text-sm font-semibold">Log progress</p>
            <LogProgressForm goalId={goal.id} unit={unit} defaultAmount={unit === "minutes" ? 30 : 1} showNote />
          </div>
        ) : null}
      </Card>

      {milestones.length ? (
        <Card>
          <CardHeader title="Milestones" subtitle={goal.goal_type === "recurring" ? "Each period you hit the target." : "Marked automatically as you log progress."} />
          <ol className="flex flex-col gap-0">
            {milestones.map((m, i) => (
              <li key={i} className="relative flex items-center gap-3 py-2">
                <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", m.reached ? "bg-accent text-accent-foreground" : m.current ? "border-2 border-gold" : "border border-line")}>
                  {m.reached ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}
                </span>
                <span className={cn("text-[14.5px]", m.reached ? "font-medium" : "text-muted")}>
                  {m.label}
                  <span className="sr-only">{m.reached ? " (reached)" : " (not yet)"}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      ) : null}

      {goal.status === "active" ? (
        <Card>
          <CardHeader
            title="Planned for this goal"
            subtitle="Tasks in the next 30 days. Completing them logs progress here automatically when the unit allows."
            action={
              <Link href="/calendar" className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-foreground">
                <CalendarPlus className="size-4" aria-hidden /> Calendar
              </Link>
            }
          />
          {planned.length ? (
            <ul className="mb-2 divide-y divide-hairline">
              {planned.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="truncate font-medium">{t.title}</span>
                  <span className="type-num shrink-0 text-[13px] text-muted">
                    {t.task_date === today ? "Today" : formatShortDate(t.task_date)}
                    {t.scheduled_start ? ` · ${formatTime12(t.scheduled_start.slice(0, 5))}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-2 text-[14px] text-muted">Nothing scheduled yet. Give this goal a place in your week.</p>
          )}
          <div className="-mx-4 -mb-4">
            <AddTaskForm goals={[{ id: goal.id, title: goal.title }]} defaultGoalId={goal.id} date={today} label="Plan a step toward this goal" />
          </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="History" />
        {entries.length ? (
          <ul className="divide-y divide-hairline">
            {entries.slice(0, 50).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-medium tabular-nums">{formatAmount(e.amount, unit)}</p>
                  <p className="truncate text-sm text-muted">
                    {formatShortDate(e.logged_for)} · {SOURCE_LABEL[e.source] ?? `By ${assistantName}`}
                    {e.note ? ` · ${e.note}` : ""}
                  </p>
                </div>
                {e.source !== "task" ? <DeleteProgressButton action={deleteProgress.bind(null, e.id)} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No progress logged yet" body="Log progress above, or complete tasks linked to this goal from your daily plan." />
        )}
      </Card>

      <Card>
        <CardHeader title="Manage" />
        <div className="flex flex-col gap-4">
          <GoalStatusActions goal={goal} />
          <EditGoal goal={goal} />
        </div>
      </Card>
    </div>
  );
}
