"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

/*
 * The Ascent as a climb: the same journey as the landing page's mountain, in
 * 2D. Each onboarding step is a camp on the trail; finishing a step moves the
 * climber up to the next one, lights the camp and announces it. The summit is
 * the First Win. Tall on wide screens (beside the steps), a band on phones
 * (above them). Motion is skipped when reduced motion is preferred.
 */

export const CAMPS = [
  { name: "Trailhead", altitude: 1200 },
  { name: "Base camp", altitude: 1850 },
  { name: "Your focus", altitude: 2400 },
  { name: "Your goal", altitude: 2950 },
  { name: "First step", altitude: 3500 },
  { name: "Your route", altitude: 4050 },
  { name: "Summit", altitude: 4506 },
] as const;

type Pt = [number, number];

const TALL: { view: string; camps: Pt[]; ridge: string; far: string; near: string; face: string; moon: Pt } = {
  view: "0 0 400 640",
  camps: [
    [96, 590],
    [236, 540],
    [130, 468],
    [258, 398],
    [150, 320],
    [246, 236],
    [204, 128],
  ],
  far: "M-400 300L-300 260L-200 290L-100 250L0 330L50 280L96 300L150 236L196 270L232 250L280 290L330 224L370 262L400 240L500 280L600 236L700 270L800 250V900H-400Z",
  ridge: "M-400 700L-200 620L-60 600L60 470L110 500L204 128L272 300L300 284L460 560L600 620L800 680V900H-400Z",
  face: "M204 128L272 300L300 284L340 380L250 330L230 240Z",
  near: "M-400 900V580L-200 560L0 560L70 536L130 572L210 548L280 584L340 556L400 570L600 550L800 570V900Z",
  moon: [318, 92],
};

const WIDE: typeof TALL = {
  view: "0 0 400 150",
  camps: [
    [28, 132],
    [78, 118],
    [124, 104],
    [170, 88],
    [216, 72],
    [262, 54],
    [306, 30],
  ],
  far: "M0 96L40 80L80 90L130 66L170 82L220 62L260 76L300 50L350 72L400 60V150H0Z",
  ridge: "M0 150L60 118L110 108L170 84L230 66L306 26L350 70L400 96V150Z",
  face: "M306 26L350 70L400 96L400 120L330 80Z",
  near: "M0 150V136L60 128L130 140L200 132L270 142L340 130L400 138V150Z",
  moon: [362, 26],
};

function path(points: Pt[]): string {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
}

export function AscentMap({ step, layout, className }: { step: number; layout: "tall" | "wide"; className?: string }) {
  const g = layout === "tall" ? TALL : WIDE;
  const at = Math.max(0, Math.min(CAMPS.length - 1, step));
  const [x, y] = g.camps[at];
  const id = `ascent-${layout}`;
  const reached = g.camps.slice(0, at + 1);

  // "Camp reached" announcement whenever the climber moves up.
  const last = useRef(at);
  const [toast, setToast] = useState<number | null>(null);
  useEffect(() => {
    if (at > last.current) {
      setToast(at);
      const t = setTimeout(() => setToast(null), 2400);
      last.current = at;
      return () => clearTimeout(t);
    }
    last.current = at;
  }, [at]);

  const small = layout === "wide";
  return (
    <div className={cn("ascent-map relative overflow-hidden", className)}>
      <svg viewBox={g.view} preserveAspectRatio={small ? "xMidYMax slice" : "xMidYMid meet"} className="mountain block size-full" aria-hidden>
        <defs>
          <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--sky-top)" />
            <stop offset="1" stopColor="var(--sky-bottom)" />
          </linearGradient>
          <radialGradient id={`${id}-glow`} cx="0.5" cy={small ? "0.1" : "0.2"} r="0.5">
            <stop offset="0" stopColor="var(--summit-light)" stopOpacity={0.25 + (at / 6) * 0.6} />
            <stop offset="1" stopColor="var(--summit-light)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" stopColor="var(--summit-light)" stopOpacity={0.3 + (at / 6) * 0.6} />
            <stop offset="1" stopColor="var(--summit-light)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="-400" y="-200" width="1200" height="1100" fill={`url(#${id}-sky)`} />
        <g className="mountain-stars" fill="var(--foreground)">
          {(small ? [[40, 20], [120, 34], [210, 14], [280, 22]] : [[40, 60], [96, 120], [150, 40], [262, 70], [356, 150], [300, 30], [60, 210]]).map(([sx, sy]) => (
            <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r="0.9" />
          ))}
        </g>
        <ellipse cx={g.camps[6][0]} cy={g.camps[6][1]} rx={small ? 160 : 220} ry={small ? 90 : 240} fill={`url(#${id}-glow)`} />
        <g transform={`translate(${g.moon[0]} ${g.moon[1]})`}>
          <circle r={small ? 9 : 14} fill="var(--summit-light)" opacity="0.9" />
          <circle r={small ? 9 : 14} cx={small ? -3.5 : -5.5} cy={small ? -2 : -3} fill={`url(#${id}-sky)`} />
        </g>
        <path d={g.far} fill="var(--ridge-far)" opacity="0.75" />
        <path d={g.ridge} fill="var(--ridge-mid)" />
        <path d={g.face} fill={`url(#${id}-face)`} />
        <path d={g.near} fill="var(--ridge-near)" />

        {/* The trail: dashed ahead, solid gold where you've climbed. */}
        <path d={path(g.camps)} fill="none" stroke="var(--summit-light)" strokeOpacity="0.4" strokeWidth={small ? 1.2 : 1.6} strokeDasharray="3 5" strokeLinecap="round" />
        {reached.length > 1 ? <path d={path(reached)} fill="none" stroke="var(--summit-light)" strokeWidth={small ? 1.8 : 2.4} strokeLinecap="round" strokeLinejoin="round" className="ascent-trail-done" /> : null}

        {g.camps.map(([cx, cy], i) => (
          <g key={i} transform={`translate(${cx} ${cy})`}>
            {i === 6 ? (
              <path d={small ? "M0 -9L0 0M0 -9L7 -6.5L0 -4" : "M0 -15L0 0M0 -15L11 -11L0 -7"} stroke="var(--summit-light)" strokeWidth={small ? 1.2 : 1.6} fill={i <= at ? "var(--summit-light)" : "none"} />
            ) : null}
            <circle r={small ? 3.4 : 5} fill={i <= at ? "var(--summit-light)" : "var(--sky-bottom)"} stroke="var(--summit-light)" strokeWidth={small ? 1 : 1.4} />
          </g>
        ))}

        {/* Camp names beside the trail (tall layout). */}
        {!small
          ? g.camps.map(([cx, cy], i) => {
              const right = i === 6 ? true : cx > 200;
              return (
                <text
                  key={`t${i}`}
                  x={right ? cx + 16 : cx - 16}
                  y={i === 6 ? cy + 4 : cy + 3.5}
                  textAnchor={right ? "start" : "end"}
                  className={cn("ascent-camp-label", i <= at && "is-reached", i === at && "is-here")}
                >
                  {i < at ? "✓ " : ""}
                  {CAMPS[i].name}
                  <tspan className="ascent-camp-alt" dx="5">
                    {CAMPS[i].altitude.toLocaleString("en-US")} m
                  </tspan>
                </text>
              );
            })
          : null}

        {/* The climber. */}
        <g className="ascent-climber" style={{ transform: `translate(${x}px, ${y}px)` }}>
          <circle r={small ? 9 : 14} fill="var(--summit-light)" opacity="0.2" className="mountain-climber-halo" />
          <circle r={small ? 4.6 : 7} fill="var(--summit-light)" stroke="var(--sky-bottom)" strokeWidth={small ? 1.4 : 2} />
        </g>
      </svg>


      <div className={cn("absolute flex items-center gap-2", small ? "left-4 top-3" : "left-6 top-6")}>
        <span className="rounded-full bg-surface/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-ink backdrop-blur">
          {CAMPS[at].altitude.toLocaleString("en-US")} m
        </span>
        {small ? <span className="text-[12px] font-medium text-foreground/80">{CAMPS[at].name}</span> : null}
      </div>

      <div aria-live="polite" className={cn("pointer-events-none absolute inset-x-0 flex justify-center", small ? "bottom-2" : "top-6")}>
        {toast != null ? (
          <p key={toast} className="ascent-camp-toast flex items-center gap-2 rounded-full border border-gold/60 bg-surface/90 px-4 py-2 text-[13px] font-semibold shadow-card backdrop-blur">
            <span className="flex size-5 items-center justify-center rounded-full bg-gold text-[#15281f]">
              <Check className="size-3" strokeWidth={3} aria-hidden />
            </span>
            {toast === 6 ? "Summit reached" : `Camp reached: ${CAMPS[toast].name}`}
          </p>
        ) : null}
      </div>
    </div>
  );
}
