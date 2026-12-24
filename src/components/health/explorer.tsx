"use client";

import { useMemo, useState } from "react";
import { Bed, Footprints, HeartPulse, Sparkles } from "lucide-react";
import type { DayHealth } from "@/lib/health/entries";
import { sleepSignal } from "@/lib/dashboard/day";
import { addDays } from "@/lib/time";
import { cn } from "@/lib/cn";

/*
 * Explore the last two weeks day by day, and see how Arovenna reads them.
 * Tap a day for its sleep, movement and energy (each with its source).
 * "If you slept…" runs the same rule Home uses for tomorrow's opening line
 * on your own recent nights, so you can see how the advisor adapts. Nothing
 * here is saved or invented.
 */

const fmt = (d: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const dow = (d: string) => new Intl.DateTimeFormat("en-US", { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const SOURCE = { synced: "Synced", manual: "Logged by you" } as const;

function avg(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function HealthExplorer({ days, today, simulated }: { days: DayHealth[]; today: string; simulated?: boolean }) {
  const [selected, setSelected] = useState(() => [...days].reverse().find((d) => d.sleepHours || d.steps || d.activeMinutes || d.energy)?.date ?? today);
  const [tonight, setTonight] = useState(7.5);
  const day = days.find((d) => d.date === selected) ?? days[days.length - 1];
  const maxSleep = Math.max(9, ...days.map((d) => d.sleepHours?.value ?? 0));

  const nights = days.filter((d) => d.sleepHours).map((d) => d.sleepHours!.value);
  const usual = avg(nights);
  const last3 = avg(days.slice(-3).filter((d) => d.sleepHours).map((d) => d.sleepHours!.value));
  const active = days.slice(-7).filter((d) => (d.activeMinutes ?? 0) > 0 || (d.steps?.value ?? 0) >= 7000).length;
  const tomorrow = addDays(today, 1);

  const reads = useMemo(() => {
    const out: string[] = [];
    if (usual != null && last3 != null && nights.length >= 5 && usual - last3 >= 0.75)
      out.push(`Your last three nights averaged ${last3.toFixed(1)} h, ${(usual - last3).toFixed(1)} h under your two-week usual. On short nights, Home suggests keeping the day light.`);
    else if (usual != null && nights.length >= 5) out.push(`You've averaged ${usual.toFixed(1)} h of sleep over two weeks.`);
    if (active) out.push(`Active on ${active} of the last 7 days.`);
    const lowEnergy = days.filter((d) => d.energy != null && d.energy <= 2);
    if (lowEnergy.length) out.push(`Energy was low on ${lowEnergy.length === 1 ? fmt(lowEnergy[0].date) : `${lowEnergy.length} days`}. Your advisor sees this when it helps you plan.`);
    return out;
  }, [usual, last3, nights.length, active, days]);

  // The same rule Home uses, with tonight's hypothetical sleep added.
  const signal = sleepSignal([...days.map((d) => ({ date: d.date, sleepHours: d.sleepHours?.value ?? null })), { date: tomorrow, sleepHours: tonight }], tomorrow);

  return (
    <section aria-labelledby="explore-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="explore-title" className="type-display text-[26px] leading-tight">
          Your two weeks
        </h2>
        {simulated ? <span className="rounded-full border border-gold/60 px-3 py-1 text-[12px] font-semibold text-gold-ink">Sample data</span> : null}
      </div>

      {/* Day strip: tap a day. */}
      <div role="listbox" aria-label="Choose a day" className="mt-5 grid grid-cols-[repeat(14,minmax(0,1fr))] items-end gap-1 sm:gap-1.5">
        {days.map((d) => {
          const h = d.sleepHours?.value ?? 0;
          const on = d.date === selected;
          const moved = (d.activeMinutes ?? 0) > 0 || (d.steps?.value ?? 0) >= 7000;
          return (
            <button
              key={d.date}
              type="button"
              role="option"
              aria-selected={on}
              aria-label={fmt(d.date)}
              onClick={() => setSelected(d.date)}
              className={cn("group flex flex-col items-center gap-1.5 rounded-xl px-0.5 pb-1.5 pt-2 transition-colors", on ? "bg-surface-2" : "hover:bg-surface-2/60")}
            >
              <div className="flex h-24 w-full items-end justify-center">
                <div
                  className={cn("w-full max-w-[18px] rounded-t-md transition-colors", h ? (h < 6.5 ? "bg-gold" : on ? "bg-foreground/60" : "bg-foreground/25") : "bg-surface-2")}
                  style={{ height: `${h ? Math.max(8, (h / maxSleep) * 100) : 6}%` }}
                />
              </div>
              <span className={cn("size-1.5 rounded-full", moved ? "bg-success" : "bg-transparent")} aria-hidden />
              <span className={cn("text-[11px]", on ? "font-semibold text-foreground" : "text-muted")}>{dow(d.date)}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        <span>Bars: hours of sleep (gold when short)</span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-success" aria-hidden /> Active day
        </span>
      </p>

      {/* The chosen day. */}
      <div className="mt-4 rounded-2xl border border-hairline p-4" aria-live="polite">
        <p className="text-[14px] font-semibold">{fmt(day.date)}</p>
        <dl className="mt-3 grid grid-cols-3 gap-3">
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-muted">
              <Bed className="size-3.5" aria-hidden /> Sleep
            </dt>
            <dd className="type-num mt-1 text-[18px] font-semibold">{day.sleepHours ? `${day.sleepHours.value} h` : "—"}</dd>
            {day.sleepHours ? <dd className="text-[11px] text-muted">{SOURCE[day.sleepHours.source]}</dd> : null}
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-muted">
              <Footprints className="size-3.5" aria-hidden /> Moved
            </dt>
            <dd className="type-num mt-1 text-[18px] font-semibold">{day.activeMinutes ? `${day.activeMinutes} min` : day.steps ? day.steps.value.toLocaleString("en-US") : "—"}</dd>
            {day.activeMinutes || day.steps ? <dd className="text-[11px] text-muted">{day.steps ? `${day.steps.value.toLocaleString("en-US")} steps · ${SOURCE[day.steps.source]}` : "Logged by you"}</dd> : null}
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-muted">
              <HeartPulse className="size-3.5" aria-hidden /> Energy
            </dt>
            <dd className="type-num mt-1 text-[18px] font-semibold">{day.energy != null ? `${day.energy}/5` : "—"}</dd>
            {day.energy != null ? <dd className="text-[11px] text-muted">Logged by you</dd> : null}
          </div>
        </dl>
      </div>

      {/* How Arovenna reads it. */}
      {reads.length ? (
        <div className="mt-5">
          <h3 className="flex items-center gap-2 text-[14px] font-semibold">
            <Sparkles className="size-4 text-gold-ink" aria-hidden /> How Arovenna reads it
          </h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-[14px] leading-snug">
            {reads.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-gold" aria-hidden />
                {r}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Try it: tonight's sleep and tomorrow's opening line. */}
      {nights.length >= 3 ? (
        <div className="mt-5 rounded-2xl bg-surface-2/60 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="tonight" className="text-[14px] font-medium">
              If you slept tonight…
            </label>
            <span className="type-num text-[22px] font-semibold text-gold-ink">{tonight} h</span>
          </div>
          <input
            id="tonight"
            type="range"
            min={4}
            max={10}
            step={0.5}
            value={tonight}
            onChange={(e) => setTonight(Number(e.target.value))}
            className="whatif-range mt-2 w-full"
            style={{ ["--fill" as string]: `${((tonight - 4) / 6) * 100}%` }}
          />
          <p className="mt-2 text-[12px] text-muted">Tomorrow, Home would open with:</p>
          <p className="mt-1 text-[15px] leading-snug">
            {signal === "short" ? "“Sleep was shorter than usual last night — worth keeping today light.”" : "Your usual read of the day, with your plan as it is."}
          </p>
        </div>
      ) : null}
    </section>
  );
}
