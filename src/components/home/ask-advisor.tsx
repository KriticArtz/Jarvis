"use client";

import Link from "next/link";
import { ArrowUp, Sparkles } from "lucide-react";
import { useState } from "react";
import { usePlanSheet } from "@/components/today/plan-sheet";

/**
 * Home's way into the Advisor: one quiet field and a few things people ask.
 * Nothing is sent until the person asks; the question opens the Advisor with
 * their real context. "Help me plan my day" opens the plan sheet instead.
 */
export function AskAdvisor({ assistantName, prompts }: { assistantName: string; prompts: string[] }) {
  const [q, setQ] = useState("");
  const openPlan = usePlanSheet();
  return (
    <div>
      <form action="/assistant" method="get" className="relative">
        <label htmlFor="home-ask" className="sr-only">
          Ask {assistantName}
        </label>
        <input
          id="home-ask"
          name="q"
          value={q}
          maxLength={500}
          autoComplete="off"
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Ask ${assistantName} anything…`}
          className="h-14 w-full rounded-full border border-line bg-surface pl-5 pr-14 text-[16px] shadow-card outline-none transition-[border-color,box-shadow] duration-(--dur-2) placeholder:text-muted focus:border-gold/70 focus:ring-4 focus:ring-ring"
        />
        <button
          type="submit"
          disabled={!q.trim()}
          aria-label="Ask"
          className="absolute right-2 top-2 flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground transition-opacity disabled:opacity-35"
        >
          <ArrowUp className="size-5" aria-hidden />
        </button>
      </form>
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Things to ask">
        <li>
          <button type="button" onClick={openPlan} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface/70 px-3.5 text-[13px] font-medium transition-colors hover:border-gold/60">
            <Sparkles className="size-3.5 text-gold-ink" aria-hidden /> Help me plan my day
          </button>
        </li>
        {prompts.map((p) => (
          <li key={p}>
            <Link
              href={`/assistant?q=${encodeURIComponent(p)}`}
              className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface/70 px-3.5 text-[13px] font-medium transition-colors hover:border-gold/60"
            >
              {p}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
