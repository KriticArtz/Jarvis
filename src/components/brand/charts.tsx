import { cn } from "@/lib/cn";

/*
 * Small, honest charts in Arovenna's style: gold bars on a quiet baseline,
 * the latest value lit, missing days left empty (never drawn as zero), and a
 * screen-reader table with the same numbers. Values come from callers only.
 */

export interface BarDatum {
  key: string;
  /** Short axis label (e.g. "M"). */
  label: string;
  /** Full label for the accessible table (e.g. "Mon, Dec 21"). */
  title: string;
  value: number | null;
}

export function BarChart({
  data,
  format = (v) => v.toLocaleString("en-US"),
  height = 120,
  caption,
  highlightLast = true,
  className,
}: {
  data: BarDatum[];
  format?: (v: number) => string;
  height?: number;
  caption: string;
  highlightLast?: boolean;
  className?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value ?? 0));
  const lastIdx = [...data].reverse().findIndex((d) => d.value != null);
  const last = lastIdx < 0 ? -1 : data.length - 1 - lastIdx;
  return (
    <figure className={className}>
      <div className="flex items-end gap-[3px] sm:gap-1.5" style={{ height }} aria-hidden>
        {data.map((d, i) => {
          const h = d.value == null ? 0 : Math.max(4, (d.value / max) * height);
          return (
            <div key={d.key} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={d.value == null ? `${d.title}: no data` : `${d.title}: ${format(d.value)}`}>
              {d.value == null ? (
                <div className="h-1 rounded-full bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)]" />
              ) : (
                <div
                  className={cn("chart-bar rounded-t-[5px] rounded-b-[2px]", highlightLast && i === last ? "bg-brand-gradient chart-bar-lit" : "bg-[color-mix(in_oklab,var(--gold)_38%,transparent)]")}
                  style={{ height: h, animationDelay: `${i * 30}ms` }}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-[3px] sm:gap-1.5" aria-hidden>
        {data.map((d) => (
          <span key={d.key} className="min-w-0 flex-1 truncate text-center text-[10.5px] text-subtle">
            {d.label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.title}</th>
              <td>{d.value == null ? "No data" : format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** One labelled figure: a big number with its unit and a quiet caption. */
export function Stat({ label, value, unit, note, className }: { label: string; value: string | null; unit?: string; note?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="type-eyebrow">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1">
        <span className="type-display text-[32px] leading-none">{value ?? "–"}</span>
        {value != null && unit ? <span className="text-[13px] text-muted">{unit}</span> : null}
      </p>
      {note ? <p className="mt-1 text-[12.5px] text-muted">{note}</p> : null}
    </div>
  );
}
