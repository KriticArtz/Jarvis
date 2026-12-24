"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Flame, Moon } from "lucide-react";
import { Mountain } from "@/components/brand/mountain";
import { cn } from "@/lib/cn";

/*
 * Today's climb: Home's daily loop made visible. Today's tasks are a short
 * climb with a summit; ticking one fills the ring, moves the climber and
 * plays a small win; finishing them all is "today's summit". Counts come
 * only from the person's real tasks (the list beside it reports them).
 */

interface Ctx {
  done: number;
  total: number;
  report: (done: number, total: number) => void;
  win: () => void;
}

const TodayCtx = createContext<Ctx | null>(null);

/** For Today's focus list: report counts and wins to the climb, when there is one. */
export function useTodayClimb() {
  return useContext(TodayCtx);
}

export function TodayClimbProvider({ initialDone, initialTotal, children }: { initialDone: number; initialTotal: number; children: ReactNode }) {
  const [counts, setCounts] = useState({ done: initialDone, total: initialTotal });
  const [burst, setBurst] = useState<{ key: number; summit: boolean } | null>(null);
  const prev = useRef(counts);
  const report = useCallback((done: number, total: number) => {
    setCounts((c) => (c.done === done && c.total === total ? c : { done, total }));
  }, []);
  const win = useCallback(() => {
    // The burst reads the counts after the list re-renders.
    requestAnimationFrame(() => setBurst({ key: Date.now(), summit: false }));
  }, []);

  useEffect(() => {
    if (counts.total > 0 && counts.done === counts.total && prev.current.done < counts.done) setBurst({ key: Date.now(), summit: true });
    prev.current = counts;
  }, [counts]);

  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(null), burst.summit ? 3200 : 1400);
    return () => clearTimeout(t);
  }, [burst]);

  const value = useMemo(() => ({ ...counts, report, win }), [counts, report, win]);
  return (
    <TodayCtx.Provider value={value}>
      {children}
      {/* In a portal, so no transformed ancestor can pull it off-screen. */}
      {burst
        ? createPortal(
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center lg:bottom-10">
        {burst ? (
          <div key={burst.key} className={cn("win-pop flex items-center gap-2.5 rounded-full border border-gold/60 bg-surface-raised px-5 py-3 shadow-lift", burst.summit && "win-pop-summit")}>
            <span className="relative flex size-7 items-center justify-center rounded-full bg-gold text-[#15281f]">
              <Check className="size-4" strokeWidth={3} aria-hidden />
              <span className="win-rays" aria-hidden />
            </span>
            <span className="text-[14px] font-semibold">{burst.summit ? "Everything for today, done" : counts.total - counts.done === 1 ? "Nice. One left today" : counts.total - counts.done > 1 ? `Nice. ${counts.total - counts.done} left today` : "Nice."}</span>
          </div>
        ) : null}
      </div>,
            document.body,
          )
        : null}
    </TodayCtx.Provider>
  );
}

function ringCopy(done: number, total: number): { big: string; line: string } {
  if (!total) return { big: "0", line: "Add one thing to start today's climb." };
  const left = total - done;
  if (!left) return { big: `${done}/${total}`, line: "Today's summit reached." };
  if (left === 1) return { big: `${done}/${total}`, line: "One more to today's summit." };
  return { big: `${done}/${total}`, line: `${left} steps to today's summit.` };
}

/** The ring and the mountain for today. */
export function TodayRing({ part }: { part: "morning" | "afternoon" | "evening" }) {
  const ctx = useTodayClimb();
  const done = ctx?.done ?? 0;
  const total = ctx?.total ?? 0;
  const pct = total ? done / total : 0;
  const { big, line } = ringCopy(done, total);
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="today-vista relative overflow-hidden rounded-[24px]">
      <Mountain altitude={pct} id="today" moon={part === "evening"} className="absolute bottom-0 right-0 h-full w-auto max-w-none" label={`Today's climb: ${done} of ${total} done`} />
      <div className={cn("today-sky pointer-events-none absolute inset-0", `today-sky-${part}`)} aria-hidden />
      <div className="relative flex items-center gap-4 p-4 sm:p-5">
        <div className="relative size-[112px] shrink-0">
          <svg viewBox="0 0 112 112" className="size-full -rotate-90" aria-hidden>
            <circle cx="56" cy="56" r={r} fill="color-mix(in oklab, var(--surface-raised) 70%, transparent)" stroke="color-mix(in oklab, var(--foreground) 12%, transparent)" strokeWidth="9" />
            <circle cx="56" cy="56" r={r} fill="none" stroke="url(#today-ring)" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="today-ring-fill" />
            <defs>
              <linearGradient id="today-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="var(--gold)" />
                <stop offset="1" stopColor="var(--summit-light)" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="type-num text-[28px] font-semibold leading-none">{big}</span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">today</span>
          </div>
        </div>
        <p className="type-display max-w-[16ch] text-[22px] leading-tight sm:text-[24px]" aria-live="polite">
          {line}
        </p>
      </div>
    </div>
  );
}

export interface WeekDay {
  date: string;
  label: string;
  state: "active" | "rest" | "missed" | "today" | "future";
}

/** Seven camps for the week, the streak, and its rest day. */
export function WeekRidge({ days, streak, restUsed }: { days: WeekDay[]; streak: number; restUsed: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <ol className="flex items-end gap-1.5 sm:gap-2" aria-label="This week">
        {days.map((d, i) => (
          <li key={d.date} className="flex flex-col items-center gap-1.5" title={d.state === "rest" ? "Rest day" : undefined}>
            <span
              className={cn(
                "flex items-center justify-center rounded-full transition-colors",
                "size-8 sm:size-9",
                d.state === "active" && "bg-gold text-[#15281f] shadow-[0_0_0_4px_color-mix(in_oklab,var(--gold)_18%,transparent)]",
                d.state === "rest" && "bg-surface-2 text-muted",
                d.state === "missed" && "border border-dashed border-line text-muted",
                d.state === "today" && "border-2 border-gold text-gold-ink",
                d.state === "future" && "border border-hairline text-muted/60",
              )}
              style={{ transform: `translateY(${-[0, 2, 4, 6, 8, 10, 12][i]}px)` }}
            >
              {d.state === "active" ? <Check className="size-4" strokeWidth={3} aria-hidden /> : d.state === "rest" ? <Moon className="size-3.5" aria-hidden /> : null}
              <span className="sr-only">{`${d.label}: ${d.state}`}</span>
            </span>
            <span className={cn("text-[11px]", d.state === "today" ? "font-semibold text-foreground" : "text-muted")}>{d.label}</span>
          </li>
        ))}
      </ol>
      <div className="sm:text-right">
        <p className="flex items-center gap-1.5 sm:justify-end text-[15px] font-semibold">
          <Flame className={cn("size-4", streak ? "text-gold-ink" : "text-muted")} aria-hidden />
          <span className="type-num">{`${streak}-day streak`}</span>
        </p>
        <p className="mt-0.5 text-[12px] text-muted">{restUsed ? "Rest day used this week" : "1 rest day a week keeps it going"}</p>
      </div>
    </div>
  );
}

const MILESTONES = [3, 7, 14, 30, 60, 100];

/** A once-only moment when the streak reaches a milestone today. */
export function StreakMilestone({ streak, activeToday }: { streak: number; activeToday: boolean }) {
  const hit = activeToday && MILESTONES.includes(streak) ? streak : null;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!hit) return;
    const key = `arovenna-milestone-${hit}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, new Date().toISOString());
    } catch {
      return;
    }
    // Shown after mount only, so it never flashes on a re-render.
    const t = setTimeout(() => setShow(true), 400);
    return () => clearTimeout(t);
  }, [hit]);
  if (!hit || !show) return null;
  return (
    <div role="status" className="milestone-card relative overflow-hidden rounded-[24px] border border-gold/50 p-5 sm:p-6">
      <div className="flex items-center gap-4">
        <span className="milestone-badge flex size-14 shrink-0 items-center justify-center rounded-full bg-gold text-[#15281f]">
          <Flame className="size-7" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-gold-ink">Milestone</p>
          <p className="type-display text-[28px] leading-tight">{hit}-day streak</p>
          <p className="text-[14px] text-muted">{hit === 3 ? "Three days in a row. This is how habits start." : hit === 7 ? "A full week of showing up. Keep the rhythm." : "Consistency is carrying you upward."}</p>
        </div>
        <button type="button" onClick={() => setShow(false)} className="self-start rounded-full px-2 py-1 text-[13px] text-muted hover:text-foreground">
          Close
        </button>
      </div>
    </div>
  );
}
