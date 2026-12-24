import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

/*
 * The mountain: Arovenna's recurring picture of the user's journey. It is
 * drawn, not photographed, so it follows the theme (ivory dawn in light
 * mode, moonlit forest in dark mode) and so its light can mean something:
 * the summit glow, the lit ridge and the climber's place on the trail all
 * come from `altitude` (0..1), which callers derive from real activity
 * (src/lib/progress/climb.ts). Decorative variants pass no altitude.
 */

/** The trail, from the trailhead (left foreground) to the summit. */
const TRAIL: [number, number][] = [
  [92, 206],
  [138, 188],
  [118, 168],
  [164, 150],
  [146, 128],
  [182, 108],
  [170, 86],
  [194, 64],
  [200, 46],
];

function along(points: [number, number][], t: number): [number, number] {
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    seg.push(d);
    total += d;
  }
  let left = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i]) {
      const k = seg[i] ? left / seg[i] : 0;
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * k, points[i][1] + (points[i + 1][1] - points[i][1]) * k];
    }
    left -= seg[i];
  }
  return points[points.length - 1];
}

const trailD = TRAIL.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");

export function Mountain({
  altitude,
  className,
  label,
  trail = altitude != null,
  moon = true,
  id = "mtn",
}: {
  /** 0..1 position on the climb; omit for a purely decorative mountain. */
  altitude?: number | null;
  className?: string;
  /** Accessible description; omit when the surrounding text already says it. */
  label?: string;
  trail?: boolean;
  moon?: boolean;
  /** Unique per page when more than one mountain is drawn (gradient ids). */
  id?: string;
}) {
  const a = altitude == null ? 0.55 : Math.max(0, Math.min(1, altitude));
  const [cx, cy] = along(TRAIL, a);
  const light = 0.18 + a * 0.82;
  return (
    <svg
      viewBox="0 0 400 220"
      preserveAspectRatio="xMidYMax slice"
      className={cn("mountain block", className)}
      style={{ "--mtn-light": light } as CSSProperties}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sky-top)" />
          <stop offset="1" stopColor="var(--sky-bottom)" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.22" r="0.5">
          <stop offset="0" stopColor="var(--summit-light)" stopOpacity="0.85" />
          <stop offset="0.45" stopColor="var(--summit-light)" stopOpacity="0.22" />
          <stop offset="1" stopColor="var(--summit-light)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="var(--summit-light)" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="var(--summit-light)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--summit-light)" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="400" height="220" fill={`url(#${id}-sky)`} />
      <g className="mountain-stars" fill="var(--foreground)">
        <circle cx="42" cy="30" r="0.9" />
        <circle cx="88" cy="58" r="0.7" />
        <circle cx="126" cy="22" r="0.8" />
        <circle cx="268" cy="36" r="0.7" />
        <circle cx="352" cy="64" r="0.9" />
        <circle cx="318" cy="18" r="0.6" />
        <circle cx="236" cy="14" r="0.6" />
      </g>
      <ellipse className="mountain-glow" cx="200" cy="58" rx="170" ry="120" fill={`url(#${id}-glow)`} />
      {moon ? (
        <g className="mountain-moon" transform="translate(316 40)">
          <circle r="11" fill="var(--summit-light)" opacity="0.9" />
          <circle r="11" cx="-4.5" cy="-2.5" fill={`url(#${id}-sky)`} />
        </g>
      ) : null}

      {/* Far range. */}
      <path d="M0 150L38 118L70 132L108 96L140 120L162 108L200 132L240 100L276 118L312 86L350 112L400 92V220H0Z" fill="var(--ridge-far)" opacity="0.75" />
      {/* The mountain. */}
      <path d="M40 220L128 128L150 140L200 44L246 116L262 106L360 220Z" fill="var(--ridge-mid)" />
      {/* Its lit face: brighter the higher the climb. */}
      <path className="mountain-face" d="M200 44L246 116L262 106L300 150L232 132L214 96Z" fill={`url(#${id}-face)`} />
      <path className="mountain-rim" d="M128 128L150 140L200 44L246 116L262 106" fill="none" stroke="var(--summit-light)" strokeWidth="1.4" strokeLinejoin="round" />
      {/* Foreground ridges. */}
      <path d="M0 220V176L54 160L96 184L150 170L210 196L262 172L318 188L368 168L400 178V220Z" fill="var(--ridge-near)" />

      {trail ? (
        <g className="mountain-trail">
          <path d={trailD} fill="none" stroke="var(--summit-light)" strokeOpacity="0.45" strokeWidth="1.1" strokeDasharray="2 3.5" strokeLinecap="round" />
          <circle cx={cx} cy={cy} r="7" fill="var(--summit-light)" opacity="0.22" className="mountain-climber-halo" />
          <circle cx={cx} cy={cy} r="3.2" fill="var(--summit-light)" stroke="var(--sky-bottom)" strokeWidth="1.2" />
        </g>
      ) : null}
    </svg>
  );
}

/** The emblem inside a thin crescent ring: the opening-screen and celebration mark. */
export function MoonRing({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("moon-ring relative inline-grid place-items-center", className)}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id="moon-ring-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--grad-from)" stopOpacity="0.95" />
            <stop offset="1" stopColor="var(--grad-to)" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <path d="M18 74A40 40 0 1 1 82 74" fill="none" stroke="url(#moon-ring-g)" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
      {children}
    </span>
  );
}
