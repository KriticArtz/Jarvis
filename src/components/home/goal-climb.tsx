"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import type { ClimbGoal } from "@/lib/dashboard/goal-climb";
import { cn } from "@/lib/cn";

/*
 * Home's one mountain: the goal you pick, its camps from the goal's own
 * target, the climber at its real progress. Finishing a task linked to the
 * goal logs progress on the server; when the page re-renders with the new
 * number the climber walks there, and passing a camp says so. Nothing moves
 * on its own.
 */

export const GOAL_STEP_EVENT = "arovenna:goal-step";
const KEY = "home-climb-goal";

/** Ask Home's mountain to show a goal (a task for it was just ticked). */
export function showGoalOnClimb(goalId: string) {
  window.dispatchEvent(new CustomEvent(GOAL_STEP_EVENT, { detail: { goalId } }));
}

// The trail, in the 800 × 460 drawing: switchbacks from the trailhead to the summit.
const TRAIL: [number, number][] = [
  [240, 430],
  [380, 392],
  [340, 350],
  [450, 318],
  [420, 276],
  [520, 236],
  [500, 190],
  [548, 140],
  [560, 86],
];
const SEG = TRAIL.slice(1).map((p, i) => Math.hypot(p[0] - TRAIL[i][0], p[1] - TRAIL[i][1]));
const TOTAL = SEG.reduce((a, b) => a + b, 0);
const clamp = (n: number) => Math.max(0, Math.min(1, n));

function pointAt(t: number): [number, number] {
  let l = clamp(t) * TOTAL;
  for (let i = 0; i < SEG.length; i++) {
    if (l <= SEG[i]) {
      const k = SEG[i] ? l / SEG[i] : 0;
      return [TRAIL[i][0] + (TRAIL[i + 1][0] - TRAIL[i][0]) * k, TRAIL[i][1] + (TRAIL[i + 1][1] - TRAIL[i][1]) * k];
    }
    l -= SEG[i];
  }
  return TRAIL[TRAIL.length - 1];
}

function pathUpTo(t: number): string {
  const pts: [number, number][] = [TRAIL[0]];
  let l = clamp(t) * TOTAL;
  for (let i = 0; i < SEG.length; i++) {
    if (l >= SEG[i]) {
      pts.push(TRAIL[i + 1]);
      l -= SEG[i];
    } else {
      const k = l / SEG[i];
      pts.push([TRAIL[i][0] + (TRAIL[i + 1][0] - TRAIL[i][0]) * k, TRAIL[i][1] + (TRAIL[i + 1][1] - TRAIL[i][1]) * k]);
      break;
    }
  }
  return path(pts);
}
const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
const STARS = [
  [60, 40],
  [140, 90],
  [210, 30],
  [300, 70],
  [380, 24],
  [640, 40],
  [700, 120],
  [770, 60],
  [90, 150],
  [620, 150],
  [520, 30],
];

function Mountain({ progress, camps }: { progress: number; camps: ClimbGoal["camps"] }) {
  const light = 0.25 + progress * 0.75;
  const [cx, cy] = pointAt(progress);
  return (
    <svg viewBox="0 0 800 460" preserveAspectRatio="xMidYMid slice" className="size-full" aria-hidden>
      <defs>
        <radialGradient id="gc-glow" cx=".7" cy=".16" r=".55">
          <stop offset="0" stopColor="var(--gc-glow)" stopOpacity={0.25 + light * 0.5} />
          <stop offset="1" stopColor="var(--gc-glow)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gc-face" x1="0" y1="0" x2=".7" y2="1">
          <stop offset="0" stopColor="var(--gc-glow)" stopOpacity={0.2 + light * 0.5} />
          <stop offset="1" stopColor="var(--gc-glow)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="gc-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--gc-mid-top)" />
          <stop offset="1" stopColor="var(--gc-mid)" />
        </linearGradient>
        <linearGradient id="gc-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--gc-sky-bottom)" stopOpacity="0" />
          <stop offset=".5" stopColor="var(--gc-sky-bottom)" stopOpacity=".55" />
          <stop offset="1" stopColor="var(--gc-sky-bottom)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="-200" y="-100" width="1200" height="700" fill="url(#gc-glow)" />
      <g className="gc-stars" fill="var(--foreground)">
        {STARS.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1" />
        ))}
      </g>
      <path transform="translate(712 84)" d="M4 -18A18 18 0 1 0 4 18A14 14 0 1 1 4 -18Z" fill="var(--gc-glow)" />
      <path d="M-200 300L-60 250L40 284L130 236L210 262L280 230L360 262L440 214L520 250L610 206L700 244L800 214L1000 250V700H-200Z" fill="var(--gc-far)" opacity=".9" />
      <rect x="-200" y="250" width="1200" height="80" fill="url(#gc-mist)" />
      <path d="M60 460L250 300L300 324L380 236L420 254L560 86L640 210L690 196L860 400L860 460Z" fill="url(#gc-mid)" />
      <path d="M560 86L640 210L690 196L760 300L620 246L590 160Z" fill="url(#gc-face)" />
      <path d="M560 86L582 124L570 120L560 136L548 118L536 124Z" fill="var(--gc-snow)" opacity=".85" />
      <path d="M380 236L392 252L384 250L376 258L370 248Z" fill="var(--gc-snow)" opacity=".6" />
      <path d="M250 300L300 324L380 236L420 254L560 86L640 210L690 196" fill="none" stroke="var(--gc-glow)" strokeOpacity={0.25 + light * 0.5} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M-200 460V404L-40 388L80 412L200 394L330 424L460 400L590 428L720 404L860 420L1000 410V460Z" fill="var(--gc-near)" />
      <path d={path(TRAIL)} fill="none" stroke="var(--gc-glow)" strokeOpacity=".45" strokeWidth="2" strokeDasharray="4 7" strokeLinecap="round" />
      <path d={pathUpTo(progress)} fill="none" stroke="var(--gold)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      {camps.map((c, i) => {
        const [x, y] = pointAt(c.at);
        const last = i === camps.length - 1;
        const reached = progress >= c.at - 1e-6;
        const right = x < 500;
        return (
          <g key={`${c.at}-${c.label}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            {last ? <path d="M0 -6V-30L18 -24L0 -18" stroke="var(--gold)" strokeWidth="2.2" fill={reached ? "var(--gold)" : "none"} /> : null}
            <circle r="7" fill={reached ? "var(--gold)" : "var(--surface-raised)"} stroke="var(--gold)" strokeWidth="2.2" />
            <text
              x={last ? -14 : right ? 14 : -14}
              y={last ? -14 : 4}
              textAnchor={last || !right ? "end" : "start"}
              fontWeight={reached ? 600 : 500}
              fill={reached ? "var(--gold-ink)" : "var(--muted)"}
              className="gc-label"
            >
              {reached && !last && i > 0 ? "✓ " : ""}
              {c.label}
            </text>
          </g>
        );
      })}
      <g transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)})`}>
        <circle r="18" fill="var(--gc-glow)" className="gc-climber-halo" />
        <circle r="10" fill="var(--gold)" stroke="var(--surface-raised)" strokeWidth="3" />
      </g>
    </svg>
  );
}

export function GoalClimb({ goals }: { goals: ClimbGoal[] }) {
  const [selected, setSelected] = useState<string | null>(goals[0]?.id ?? null);
  const goal = goals.find((g) => g.id === selected) ?? goals[0] ?? null;
  // What the drawing shows, per goal; moves toward the real ratio.
  const [shown, setShown] = useState<Record<string, number>>(() => Object.fromEntries(goals.map((g) => [g.id, g.ratio ?? 0])));
  const [camp, setCamp] = useState<{ key: number; text: string } | null>(null);
  const frame = useRef(0);
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  // Remember the goal they were looking at; follow a goal whose task was just ticked.
  useEffect(() => {
    const saved = window.localStorage.getItem(KEY);
    const onStep = (e: Event) => {
      const id = (e as CustomEvent<{ goalId: string }>).detail?.goalId;
      if (id && goals.some((g) => g.id === id)) setSelected(id);
    };
    if (saved && goals.some((g) => g.id === saved)) queueMicrotask(() => setSelected(saved));
    window.addEventListener(GOAL_STEP_EVENT, onStep);
    return () => window.removeEventListener(GOAL_STEP_EVENT, onStep);
  }, [goals]);

  // Walk the climber to the goal's real progress when it changes.
  useEffect(() => {
    if (!goal) return;
    const to = goal.ratio ?? 0;
    const from = shownRef.current[goal.id] ?? to;
    if (Math.abs(from - to) < 1e-6) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const crossed = goal.camps.filter((c) => c.at > from + 1e-6 && c.at <= to + 1e-6).at(-1);
    const finish = () => {
      if (crossed && to > from) setCamp({ key: performance.now(), text: `${crossed.at >= 1 ? "Summit reached" : "Camp reached"}: ${crossed.label}` });
    };
    if (reduce) {
      frame.current = requestAnimationFrame(() => {
        setShown((s) => ({ ...s, [goal.id]: to }));
        finish();
      });
      return () => cancelAnimationFrame(frame.current);
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1100);
      const v = from + (to - from) * (1 - Math.pow(1 - k, 3));
      setShown((s) => ({ ...s, [goal.id]: v }));
      if (k < 1) frame.current = requestAnimationFrame(step);
      else finish();
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [goal]);

  const pick = (id: string) => {
    setSelected(id);
    window.localStorage.setItem(KEY, id);
  };

  const progress = goal ? (shown[goal.id] ?? goal.ratio ?? 0) : 0;

  return (
    <section aria-labelledby="climb-title" className="goal-climb relative isolate flex flex-col overflow-hidden rounded-panel shadow-card sm:block sm:h-[460px]">
      {/* Phones: the title and goals sit above the mountain; wider screens lay them over its sky. */}
      <div className="relative order-2 -mt-8 h-[300px] [mask-image:linear-gradient(transparent,#000_22%)] sm:absolute sm:inset-0 sm:mt-0 sm:h-full sm:[mask-image:none]">
        <Mountain progress={progress} camps={goal?.camps ?? [{ at: 0, label: "Start" }, { at: 1, label: "Your first goal" }]} />
      </div>
      <div className="pointer-events-none relative z-10 order-1 flex flex-col gap-3 px-5 pt-5 sm:absolute sm:inset-x-7 sm:top-6 sm:p-0">
        <div>
          <p className="text-[12px] font-semibold text-gold-ink">Your climb</p>
          <h2 id="climb-title" className="type-display mt-0.5 line-clamp-2 max-w-[22ch] text-[27px] leading-[1.05] sm:text-[34px]">
            {goal ? goal.title : "Choose the summit you're climbing toward"}
          </h2>
        </div>
        {goals.length > 1 ? (
          <div role="group" aria-label="Your goals" className="pointer-events-auto -mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:max-w-[62%] sm:flex-wrap sm:overflow-visible sm:px-0">
            {(["long_term", "daily"] as const).map((h) => {
              const group = goals.filter((g) => g.horizon === h);
              if (!group.length) return null;
              return (
                <span key={h} className="contents">
                  {goals.some((g) => g.horizon !== h) ? (
                    <span className="flex min-h-9 shrink-0 items-center pl-1 pr-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{h === "daily" ? "Daily" : "Long-term"}</span>
                  ) : null}
                  {group.map((g) => (
                    <button
                        key={g.id}
                        type="button"
                        aria-pressed={g.id === goal?.id}
                        onClick={() => pick(g.id)}
                        className={cn(
                          "min-h-9 max-w-[16rem] shrink-0 truncate rounded-full px-3.5 text-[13px] backdrop-blur-md transition-colors",
                          "bg-[color-mix(in_oklab,var(--surface-raised)_72%,transparent)] shadow-[inset_0_0_0_1px_var(--hairline)]",
                          g.id === goal?.id ? "text-gold-ink shadow-[inset_0_0_0_1px_var(--gold)]" : "text-muted hover:text-foreground",
                        )}
                      >
                        {g.title}
                      </button>
                  ))}
                </span>
              );
            })}
          </div>
        ) : null}
        {goal ? (
          goal.ratio == null ? (
            <p className="max-w-[30ch] text-[15px] leading-snug text-muted">
              {goal.detail}{" "}
              <Link href={`/goals/${goal.id}`} className="pointer-events-auto font-semibold text-gold-ink underline decoration-gold/40 underline-offset-4">
                Set a target
              </Link>
            </p>
          ) : (
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="type-num text-[34px] font-bold leading-none tracking-tight sm:text-[40px]">{goal.headline}</span>
              <span className="text-[14px] text-muted">{goal.detail}</span>
            </p>
          )
        ) : (
          <Link href="/goals?new=1" className="pointer-events-auto inline-flex min-h-11 w-fit items-center rounded-full bg-accent px-5 text-[15px] font-semibold text-accent-foreground">
            Set your first goal
          </Link>
        )}
      </div>
      {goal ? (
        <Link
          href={`/goals/${goal.id}`}
          className="absolute bottom-4 right-4 z-10 inline-flex min-h-10 items-center rounded-full bg-[color-mix(in_oklab,var(--surface-raised)_80%,transparent)] px-4 text-[13px] font-medium backdrop-blur-md hover:text-gold-ink sm:bottom-5 sm:right-5"
        >
          Goal details
        </Link>
      ) : null}
      {camp ? (
        <p key={camp.key} role="status" className="gc-camp-toast pointer-events-none absolute z-20 left-1/2 top-1/2 flex items-center gap-2.5 whitespace-nowrap rounded-full border border-gold bg-surface-raised px-4 py-2.5 text-[14px] font-semibold shadow-lift">
          <span className="flex size-[22px] items-center justify-center rounded-full bg-gold text-accent-foreground">
            <Check className="size-3.5" strokeWidth={3} aria-hidden />
          </span>
          {camp.text}
        </p>
      ) : null}
    </section>
  );
}
