"use client";

import { useState } from "react";
import styles from "./waitlist.module.css";

type Bucket = "day" | "week" | "month";

function label(iso: string, bucket: Bucket, long = false): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (bucket === "month") {
    return long
      ? d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
      : `${d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })} ’${String(d.getUTCFullYear()).slice(2)}`;
  }
  const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return bucket === "week" && long ? `Week of ${day}` : day;
}

/** Single-series bar chart of signups per bucket, with a hover/focus readout and a screen-reader table. */
export function TrendChart({ bucket, points }: { bucket: Bucket; points: { bucketStart: string; signups: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.signups));
  // A tidy top for the y axis: 1, 2, 5 × 10^n.
  const mag = 10 ** Math.floor(Math.log10(max));
  const top = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= max) ?? max;
  const W = 720;
  const H = 220;
  const padL = 36;
  const padB = 26;
  const plotW = W - padL;
  const plotH = H - padB - 8;
  const slot = plotW / points.length;
  const barW = Math.max(3, Math.min(28, slot - 2));
  const every = Math.ceil(points.length / 8);
  const shown = hover ?? points.length - 1;
  const current = points[shown];

  return (
    <div className={styles.chart}>
      <p className={styles.readout} aria-live="polite">
        <strong>{current?.signups ?? 0}</strong> {current?.signups === 1 ? "registration" : "registrations"} ·{" "}
        {current ? label(current.bucketStart, bucket, true) : ""}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label="New registrations per period" onMouseLeave={() => setHover(null)}>
        {(top % 2 === 0 ? [0, 0.5, 1] : [0, 1]).map((f) => {
          const y = 8 + plotH - f * plotH;
          return (
            <g key={f}>
              <line x1={padL} x2={W} y1={y} y2={y} className={styles.grid} />
              <text x={padL - 8} y={y + 4} textAnchor="end" className={styles.axis}>
                {Math.round(top * f)}
              </text>
            </g>
          );
        })}
        {points.map((p, i) => {
          const h = (p.signups / top) * plotH;
          const x = padL + i * slot + (slot - barW) / 2;
          const y = 8 + plotH - h;
          return (
            <g key={p.bucketStart}>
              {/* Hit target: the whole column, bigger than the bar. */}
              <rect
                x={padL + i * slot}
                y={8}
                width={slot}
                height={plotH}
                fill="transparent"
                tabIndex={0}
                aria-label={`${label(p.bucketStart, bucket, true)}: ${p.signups}`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              />
              {p.signups > 0 && (
                <path
                  d={`M${x},${8 + plotH} V${y + Math.min(4, h)} Q${x},${y} ${x + Math.min(4, barW / 2)},${y} H${x + barW - Math.min(4, barW / 2)} Q${x + barW},${y} ${x + barW},${y + Math.min(4, h)} V${8 + plotH} Z`}
                  className={i === shown ? styles.barActive : styles.bar}
                  pointerEvents="none"
                />
              )}
              {i % every === (points.length - 1) % every && (
                <text
                  x={i === points.length - 1 ? W : padL + i * slot + slot / 2}
                  y={H - 6}
                  textAnchor={i === points.length - 1 ? "end" : "middle"}
                  className={styles.axis}
                >
                  {label(p.bucketStart, bucket)}
                </text>
              )}
            </g>
          );
        })}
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
