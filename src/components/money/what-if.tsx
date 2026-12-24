"use client";

import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { money } from "@/lib/money/format";
import { whatIf, type WhatIfGoal } from "@/lib/money/what-if";
import { cn } from "@/lib/cn";

/*
 * Try it before you change anything: drag to put aside more each month (or
 * tap a suggestion drawn from your own budget) and see when each savings goal
 * would be reached. Nothing is saved; it's arithmetic on your goals.
 */

function monthYear(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

export interface WhatIfSuggestion {
  label: string;
  amount: number;
}

export function SavingsWhatIf({ goals, suggestions, today, simulated }: { goals: WhatIfGoal[]; suggestions: WhatIfSuggestion[]; today: string; simulated?: boolean }) {
  const [extra, setExtra] = useState(0);
  const results = useMemo(() => whatIf(goals, extra, today), [goals, extra, today]);
  const max = 500;

  return (
    <section aria-labelledby="whatif-title" className="rounded-panel bg-surface-raised p-6 shadow-card sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="whatif-title" className="type-display text-[28px] leading-tight">
          What if you saved a little more?
        </h2>
        <span className="rounded-full bg-surface-2 px-3 py-1 text-[12px] font-medium text-muted">{simulated ? "Sample goals · estimate" : "Estimate · nothing changes until you do"}</span>
      </div>
      <p className="mt-2 max-w-[62ch] text-[14px] text-muted">The extra goes to your first open goal, then rolls on to the next once it&apos;s reached.</p>

      <div className="mt-6">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="whatif-extra" className="text-[14px] font-medium">
            Extra each month
          </label>
          <span className="type-num text-[26px] font-semibold text-gold-ink">{money(extra)}</span>
        </div>
        <input
          id="whatif-extra"
          type="range"
          min={0}
          max={max}
          step={10}
          value={extra}
          onChange={(e) => setExtra(Number(e.target.value))}
          className="whatif-range mt-3 w-full"
          style={{ ["--fill" as string]: `${(extra / max) * 100}%` }}
        />
        {suggestions.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setExtra(Math.min(max, s.amount))}
                className={cn("min-h-9 rounded-full border px-3 text-[13px] font-medium transition-colors", extra === Math.min(max, s.amount) ? "border-gold bg-gold/15 text-gold-ink" : "border-hairline hover:border-gold/60")}
              >
                {s.label} <span className="type-num text-muted">+{money(s.amount)}</span>
              </button>
            ))}
            {extra ? (
              <button type="button" onClick={() => setExtra(0)} className="min-h-9 rounded-full px-3 text-[13px] text-muted hover:text-foreground">
                Reset
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <ul className="mt-6 flex flex-col gap-4">
        {results.map((r, i) => {
          const g = goals[i];
          const pct = Math.min(100, (g.current / Math.max(1, g.target)) * 100);
          const sooner = r.baseMonths != null && r.newMonths != null ? Math.round((r.baseMonths - r.newMonths) * 30.44) : null;
          return (
            <li key={r.name} className="rounded-2xl border border-hairline p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-[15px] font-semibold">{r.name}</span>
                <span className="type-num text-[13px] text-muted">
                  {money(g.current)} of {money(g.target)}
                  {g.monthly ? ` · ${money(g.monthly)} a month` : ""}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]">
                <span className={cn("type-num", extra > 0 && r.newDate !== r.baseDate && "text-muted line-through decoration-muted/50")}>{r.baseDate ? monthYear(r.baseDate) : "No date yet"}</span>
                {extra && r.newDate !== r.baseDate ? (
                  <>
                    <ArrowRight className="size-3.5 text-muted" aria-hidden />
                    <span className="type-num font-semibold text-gold-ink">{r.newDate ? monthYear(r.newDate) : "No date yet"}</span>
                    {sooner && sooner > 6 ? <span className="text-[13px] text-muted">· about {sooner >= 60 ? `${Math.round(sooner / 30.44)} months` : `${Math.round(sooner / 7)} weeks`} sooner</span> : null}
                  </>
                ) : null}
                {g.targetDate ? (
                  <span className={cn("ml-auto rounded-full px-2.5 py-0.5 text-[12px] font-medium", (extra ? r.newOnTime : r.baseOnTime) ? "bg-success-soft text-success" : "bg-surface-2 text-muted")}>
                    {(extra ? r.newOnTime : r.baseOnTime) ? "On time" : `Target ${monthYear(g.targetDate)}`}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
