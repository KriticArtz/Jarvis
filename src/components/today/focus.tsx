"use client";

import { useActionState, useEffect, useOptimistic, useTransition } from "react";
import { useTodayClimb } from "@/components/home/today-climb";
import { showGoalOnClimb } from "@/components/home/goal-climb";
import Link from "next/link";
import { BellRing, Check, ChevronRight, Plus } from "lucide-react";
import { setTaskStatus } from "@/lib/actions/tasks";
import { logProgress } from "@/lib/actions/goals";
import type { ActionResult } from "@/lib/actions/result";
import { useToast } from "@/components/ui/toast";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatTime12, timeToMinutes } from "@/lib/time";
import type { Reminder } from "@/lib/reminders";
import { cn } from "@/lib/cn";

export interface FocusTask {
  id: string;
  title: string;
  status: "pending" | "done" | "skipped";
  start: string | null;
  isPriority: boolean;
  goalTitle: string | null;
  /** On Home, ticking a goal's task turns the mountain to that goal. */
  goalId?: string | null;
}

/**
 * Today's Focus: the few things that matter today (priorities first, then
 * whatever is still open), each one tap from done. Optimistic, like the day
 * view; the server re-renders progress and the climb afterwards.
 */
export function TodaysFocus({ tasks, limit = 4 }: { tasks: FocusTask[]; limit?: number }) {
  const [items, apply] = useOptimistic(tasks, (state: FocusTask[], c: { id: string; status: FocusTask["status"] }) => state.map((t) => (t.id === c.id ? { ...t, status: c.status } : t)));
  const [, start] = useTransition();
  const toast = useToast();
  const shown = items.slice(0, limit);
  const more = items.length - shown.length;
  // On Home, today's climb (ring, mountain, wins) follows this list.
  const climb = useTodayClimb();
  const counted = items.filter((t) => t.status !== "skipped");
  const doneCount = counted.filter((t) => t.status === "done").length;
  useEffect(() => {
    climb?.report(doneCount, counted.length);
  }, [climb, doneCount, counted.length]);

  const toggle = (t: FocusTask) =>
    start(async () => {
      const status = t.status === "done" ? "pending" : "done";
      apply({ id: t.id, status });
      if (status === "done") climb?.win();
      if (t.goalId) showGoalOnClimb(t.goalId);
      const res = await setTaskStatus(t.id, status);
      if (!res.ok) toast({ title: "Couldn't update that task", description: "Nothing was changed.", tone: "danger" });
      else if (status === "done" && !climb) toast({ title: `Done: ${t.title}`, tone: "success" });
    });

  if (!items.length) {
    return (
      <p className="text-[14px] leading-relaxed text-muted">
        Nothing on today&apos;s list yet. Add one thing that would make today count, or let your Advisor plan the day with you.
      </p>
    );
  }
  return (
    <>
      <ul className="flex flex-col">
        {shown.map((t) => {
          const done = t.status === "done";
          return (
            <li key={t.id} className="border-b border-hairline last:border-b-0">
              <button
                type="button"
                onClick={() => toggle(t)}
                aria-pressed={done}
                className="group flex min-h-12 w-full items-center gap-3 py-2.5 text-left focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border transition-[background-color,border-color,transform] duration-(--dur-2) ease-spring group-active:scale-90 group-focus-visible:ring-4 group-focus-visible:ring-ring",
                    done ? "check-pop border-transparent bg-accent text-accent-foreground" : "border-line bg-transparent",
                  )}
                >
                  {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[15px] font-medium transition-colors", done && "text-muted line-through decoration-[1.5px]")}>{t.title}</span>
                  {t.start || t.goalTitle ? (
                    <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                      {[t.start ? formatTime12(t.start) : null, t.goalTitle].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                </span>
                {t.isPriority && !done ? <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-semibold text-gold-ink">Priority</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {more > 0 ? <p className="mt-2 text-[13px] text-muted">+{more} more on your day below</p> : null}
    </>
  );
}

export interface HabitItem {
  id: string;
  title: string;
  label: string;
  ratio: number | null;
  pace: "ahead" | "on_track" | "behind" | "done" | "not_applicable";
  /** A count-style unit (times, sessions, workouts): one tap logs one. */
  quickLog: boolean;
}

/** Today's habits: recurring goals with this period's real progress, one tap to log a count. */
export function TodaysHabits({ habits, today }: { habits: HabitItem[]; today: string }) {
  if (!habits.length) {
    return (
      <p className="text-[14px] leading-relaxed text-muted">
        Habits are recurring goals, like working out 4 times a week.{" "}
        <Link href="/goals?new=1" className="font-medium text-foreground underline decoration-line underline-offset-4 hover:decoration-current">
          Add one
        </Link>{" "}
        and it will show up here.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3.5">
      {habits.map((h) => (
        <li key={h.id} className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <Link href={`/goals/${h.id}`} className="truncate text-[15px] font-medium hover:underline">
                {h.title}
              </Link>
              <span className="type-num shrink-0 text-[12.5px] text-muted">{h.label}</span>
            </div>
            {h.ratio != null ? (
              <ProgressBar className="mt-2" value={h.ratio} label={`${h.title} progress`} tone={h.pace === "done" ? "success" : h.pace === "behind" ? "warning" : "accent"} />
            ) : null}
          </div>
          {h.quickLog && h.pace !== "done" ? <QuickLog goalId={h.id} title={h.title} today={today} /> : (
            <Link href={`/goals/${h.id}`} aria-label={`Open ${h.title}`} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground">
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

function QuickLog({ goalId, title, today }: { goalId: string; title: string; today: string }) {
  const toast = useToast();
  const [, action, pending] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const res = await logProgress(prev, fd);
    toast(res.ok ? { title: `Logged: ${title}`, tone: "success" } : { title: "Couldn't log that", description: res.error ?? "Nothing was changed.", tone: "danger" });
    return res;
  }, { ok: false });
  return (
    <form action={action}>
      <input type="hidden" name="goal_id" value={goalId} />
      <input type="hidden" name="amount" value="1" />
      <input type="hidden" name="logged_for" value={today} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Log one for ${title}`}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent transition-transform duration-(--dur-2) ease-spring hover:bg-accent hover:text-accent-foreground active:scale-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
      >
        <Plus className="size-4" strokeWidth={2.4} aria-hidden />
      </button>
    </form>
  );
}

/** Today's reminders under the habits: past ones dimmed, the next one marked. */
export function TodaysReminders({ reminders, nowMinutes }: { reminders: Reminder[]; nowMinutes: number }) {
  if (!reminders.length) return null;
  const next = reminders.find((r) => timeToMinutes(r.remindAt) >= nowMinutes)?.id ?? null;
  return (
    <div className="mt-4 border-t border-hairline pt-3">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Reminders</h3>
        <Link href="/notifications" className="text-[12.5px] font-medium text-muted hover:text-foreground">
          Manage
        </Link>
      </div>
      <ul className="flex flex-col">
        {reminders.map((r) => {
          const past = timeToMinutes(r.remindAt) < nowMinutes;
          return (
            <li key={r.id} className={cn("flex items-center gap-2.5 py-1.5 text-[14px]", past && "text-muted")}>
              <BellRing className={cn("size-4 shrink-0", r.id === next ? "text-gold-ink" : "text-subtle")} aria-hidden />
              <span className="type-num w-[68px] shrink-0 text-[13px]">{formatTime12(r.remindAt)}</span>
              <span className={cn("min-w-0 flex-1 truncate", r.id === next && "font-medium")}>{r.title}</span>
              {r.id === next ? <span className="text-[11.5px] font-semibold text-gold-ink">Next</span> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
