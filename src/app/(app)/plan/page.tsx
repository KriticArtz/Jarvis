import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Repeat, Sparkles } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getCommitments, getGoals, getTasksBetween } from "@/lib/data/queries";
import { loadCalendar } from "@/lib/integrations/calendar/context";
import { addDays, formatLongDate, formatTime12, isoWeekday, localDate, weekStart } from "@/lib/time";
import { AreaHero } from "@/components/app/area-hero";
import { PlanNav } from "@/components/plan/plan-nav";
import { TodaysFocus, type FocusTask } from "@/components/today/focus";
import { AddTaskForm } from "@/components/dashboard/add-task-form";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Life" };

const DOW = ["M", "T", "W", "T", "F", "S", "S"];
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/**
 * Plan: the week at a glance and one day in detail, with tasks (linked to
 * goals), calendar events and routines together. Everything shown is the
 * user's own data; adding a task here can target any day and any goal.
 */
export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const { supabase, userId, profile } = await requireOnboardedUser();
  const tz = profile.timezone || "UTC";
  const today = localDate(tz);
  const params = await searchParams;
  const selected = isDate(params.date) ? params.date : today;
  const monday = weekStart(selected);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  const [tasks, goals, routines, calendar] = await Promise.all([
    getTasksBetween(supabase, userId, monday, addDays(monday, 6)),
    getGoals(supabase, userId, ["active"]),
    getCommitments(supabase, userId),
    loadCalendar(supabase, userId, { tz, from: monday, days: 7 }).catch(() => null),
  ]);
  const goalTitle = new Map(goals.map((g) => [g.id, g.title]));
  const dayTasks = tasks.filter((t) => t.task_date === selected && t.status !== "skipped");
  const focus: FocusTask[] = dayTasks
    .sort((a, b) => Number(b.is_priority) - Number(a.is_priority) || (a.scheduled_start ?? "99").localeCompare(b.scheduled_start ?? "99") || a.sort_order - b.sort_order)
    .map((t) => ({ id: t.id, title: t.title, status: t.status, start: t.scheduled_start?.slice(0, 5) ?? null, isPriority: t.is_priority, goalTitle: t.goal_id ? (goalTitle.get(t.goal_id) ?? null) : null }));
  const events = calendar?.days.find((d) => d.date === selected)?.events ?? [];
  const dow = isoWeekday(selected);
  const dayRoutines = routines.filter((r) => r.days_of_week.includes(dow));
  const count = (d: string) => tasks.filter((t) => t.task_date === d && t.status !== "skipped");
  const goalsThisWeek = goals
    .map((g) => ({ g, n: tasks.filter((t) => t.goal_id === g.id && t.status !== "skipped").length }))
    .filter((x) => x.n > 0);
  const unplanned = goals.filter((g) => !goalsThisWeek.some((x) => x.g.id === g.id));
  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${selected}T00:00:00Z`));

  return (
    <div data-layout="wide" className="mx-auto w-full max-w-[1100px]">
      <PlanNav />
      <AreaHero
        eyebrow={monthLabel}
        title={<>Your <em>life,</em> this week.</>}
        line="Your days, routines and calendar, in one place."
        actions={
          <Link href="/plan/day" className={buttonClass("gold", "md")}>
            <Sparkles className="size-4" aria-hidden /> Plan my day
          </Link>
        }
        className="mb-6"
      />

      <nav aria-label="Week" className="mb-6 flex items-center gap-2">
        <Link href={`/plan?date=${addDays(monday, -7)}`} scroll={false} className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2" aria-label="Previous week">
          ‹
        </Link>
        <ol className="grid flex-1 grid-cols-7 gap-1.5">
          {week.map((d, i) => {
            const n = count(d);
            const done = n.filter((t) => t.status === "done").length;
            const active = d === selected;
            return (
              <li key={d}>
                <Link
                  href={`/plan?date=${d}`}
                  scroll={false}
                  aria-current={active ? "date" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-tile py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
                    active ? "tab-active" : "hover:bg-surface-2",
                  )}
                >
                  <span className={cn("text-[11px] font-medium", active ? "" : "text-muted")}>{DOW[i]}</span>
                  <span className={cn("type-num text-[17px] font-semibold", d === today && !active && "text-gold-ink")}>{Number(d.slice(8))}</span>
                  <span className="flex h-1.5 gap-0.5" aria-label={n.length ? `${done} of ${n.length} done` : "Nothing planned"}>
                    {n.slice(0, 4).map((t) => (
                      <span key={t.id} className={cn("size-1.5 rounded-full", t.status === "done" ? (active ? "bg-current" : "bg-accent") : "bg-[color-mix(in_oklab,currentColor_35%,transparent)]")} />
                    ))}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
        <Link href={`/plan?date=${addDays(monday, 7)}`} scroll={false} className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2" aria-label="Next week">
          ›
        </Link>
      </nav>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="day-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="day-title" className="type-display text-[26px] leading-tight">
              {selected === today ? "Today" : formatLongDate(selected)}
            </h2>
            {selected !== today ? (
              <Link href="/plan" scroll={false} className="text-[13px] font-medium text-muted hover:text-foreground">
                Back to today
              </Link>
            ) : null}
          </div>

          {events.length || dayRoutines.length ? (
            <ul className="mb-4 flex flex-col gap-1.5">
              {events.map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-control bg-surface-2/70 px-3 py-2 text-[14px]">
                  <CalendarDays className="size-4 shrink-0 text-accent" aria-hidden />
                  <span className="type-time w-16 shrink-0 text-[12.5px] text-muted">{e.allDay ? "All day" : formatTime12(e.start)}</span>
                  <span className="truncate font-medium">{e.title}</span>
                </li>
              ))}
              {dayRoutines.map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-control px-3 py-2 text-[14px] shadow-[inset_0_0_0_1px_var(--hairline)]">
                  <Repeat className="size-4 shrink-0 text-gold-ink" aria-hidden />
                  <span className="type-time w-16 shrink-0 text-[12.5px] text-muted">{formatTime12(r.start_time.slice(0, 5))}</span>
                  <span className="truncate">{r.title}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <TodaysFocus tasks={focus} limit={50} />
          <div className="-mx-2 mt-2 border-t border-hairline">
            <AddTaskForm goals={goals.map((g) => ({ id: g.id, title: g.title }))} date={selected < today ? today : selected} label={selected === today ? "Add a task" : "Add a task for this day"} />
          </div>
        </section>

        <aside className="flex flex-col gap-5">
          <section aria-labelledby="week-goals" className="rounded-panel bg-surface-raised p-5 shadow-card">
            <h2 id="week-goals" className="type-eyebrow mb-3">
              Goals this week
            </h2>
            {goalsThisWeek.length ? (
              <ul className="flex flex-col gap-2">
                {goalsThisWeek.map(({ g, n }) => (
                  <li key={g.id} className="flex items-center justify-between gap-3 text-[14px]">
                    <Link href={`/goals/${g.id}`} className="truncate font-medium hover:underline">
                      {g.title}
                    </Link>
                    <span className="type-num shrink-0 text-muted">
                      {n} {n === 1 ? "task" : "tasks"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-muted">No tasks linked to a goal this week yet.</p>
            )}
            {unplanned.length ? (
              <div className="mt-4 border-t border-hairline pt-3">
                <p className="mb-2 text-[13px] text-muted">Not planned this week:</p>
                <ul className="flex flex-wrap gap-1.5">
                  {unplanned.map((g) => (
                    <li key={g.id}>
                      <Link href={`/goals/${g.id}`} className="inline-flex h-8 items-center rounded-full bg-gold-soft px-3 text-[12.5px] font-medium text-gold-ink hover:brightness-95">
                        {g.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
          {!calendar ? (
            <Link href="/settings#integrations" className="rounded-panel bg-surface-2/70 p-5 text-[14px] hover:bg-surface-2">
              <span className="font-semibold">Connect Google Calendar</span>
              <span className="mt-1 block text-muted">See meetings and events here, and let plans avoid them.</span>
            </Link>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
