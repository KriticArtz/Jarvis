"use client";

import { useId, useState } from "react";
import styles from "./waitlist.module.css";

type Bucket = "day" | "week" | "month";

function label(iso: string, bucket: Bucket, long = false): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (bucket === "month") {
    return long
      ? d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
      : `${d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })} \u2019${String(d.getUTCFullYear()).slice(2)}`;
  }
  const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return bucket === "week" && long ? `Week of ${day}` : day;
}

/** Monotone cubic path (Fritsch–Carlson): smooth, but never overshoots between points or dips below zero. */
function smoothPath(pts: [number, number][]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n < 3) return pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    m.push((pts[i + 1][1] - pts[i][1]) / dx[i]);
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]));
  t.push(m[n - 2]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + h * t[i]} ${pts[i + 1][0] - h},${pts[i + 1][1] - h * t[i + 1]} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

/** Single-series area chart of signups per period, with a crosshair readout and a screen-reader table. */
export function TrendChart({ bucket, points }: { bucket: Bucket; points: { bucketStart: string; signups: number }[] }) {
  const gid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.signups));
  const mag = 10 ** Math.floor(Math.log10(max));
  const top = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= max) ?? max;
  const W = 760;
  const H = 220;
  const padL = 34;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const step = points.length > 1 ? plotW / (points.length - 1) : 0;
  const xy = points.map((p, i) => [padL + i * step, padT + plotH - (p.signups / top) * plotH] as [number, number]);
  const line = smoothPath(xy);
  const area = xy.length ? `${line} L${xy[xy.length - 1][0]},${padT + plotH} L${xy[0][0]},${padT + plotH} Z` : "";
  const every = Math.ceil(points.length / 7);
  const shown = hover ?? points.length - 1;
  const current = points[shown];
  const ticks = top % 2 === 0 ? [0, 0.5, 1] : [0, 1];

  return (
    <div className={styles.chart}>
      <p className={styles.readout} aria-live="polite">
        <strong>{current?.signups ?? 0}</strong> {current?.signups === 1 ? "registration" : "registrations"}
        <span className={styles.muted}> · {current ? label(current.bucketStart, bucket, true) : ""}</span>
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={styles.svg}
        role="img"
        aria-label="New registrations per period"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          const i = step ? Math.round((x - padL) / step) : 0;
          setHover(Math.max(0, Math.min(points.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id={`fill-${gid}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#d8be80" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#d8be80" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((f) => {
          const y = padT + plotH - f * plotH;
          return (
            <g key={f}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} className={styles.gridLine} />
              <text x={padL - 10} y={y + 4} textAnchor="end" className={styles.axis}>
                {Math.round(top * f)}
              </text>
            </g>
          );
        })}
        <path d={area} fill={`url(#fill-${gid})`} />
        <path d={line} className={styles.line} />
        {xy[shown] && (
          <g pointerEvents="none">
            <line x1={xy[shown][0]} x2={xy[shown][0]} y1={padT} y2={padT + plotH} className={styles.crosshair} />
            <circle cx={xy[shown][0]} cy={xy[shown][1]} r="5.5" className={styles.dot} />
          </g>
        )}
        {points.map((p, i) =>
          i % every === (points.length - 1) % every ? (
            <text
              key={p.bucketStart}
              x={xy[i][0]}
              y={H - 6}
              textAnchor={i === points.length - 1 ? "end" : i === 0 ? "start" : "middle"}
              className={styles.axis}
            >
              {label(p.bucketStart, bucket)}
            </text>
          ) : null,
        )}
      </svg>
      <table className={styles.srOnly}>
        <caption>New registrations per period</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.bucketStart}>
              <th scope="row">{label(p.bucketStart, bucket, true)}</th>
              <td>{p.signups}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
