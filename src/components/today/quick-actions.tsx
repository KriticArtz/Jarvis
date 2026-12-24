"use client";

import Link from "next/link";
import { CalendarPlus, NotebookPen, Sparkles, Target } from "lucide-react";
import { usePlanSheet } from "./plan-sheet";

const tile =
  "group flex w-full min-h-[72px] flex-col justify-between gap-2 rounded-tile bg-surface-2/80 p-3 text-left text-[13.5px] font-semibold transition-[background-color,transform] duration-(--dur-2) ease-soft hover:bg-surface-2 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring";
const icon = "size-[18px] text-accent";

/** Quick actions: each one opens a real flow (the plan sheet, a new goal, the calendar, the weekly review). */
export function QuickActions({ assistantName }: { assistantName: string }) {
  const openPlan = usePlanSheet();
  return (
    <nav aria-label="Quick actions">
      <ul className="grid grid-cols-2 gap-2">
        <li>
          <button type="button" onClick={openPlan} className={tile}>
            <Sparkles className={icon} aria-hidden />
            Plan my day
            <span className="sr-only"> with {assistantName}</span>
          </button>
        </li>
        <li>
          <Link href="/goals?new=1" className={tile}>
            <Target className={icon} aria-hidden />
            New goal
          </Link>
        </li>
        <li>
          <Link href="/calendar" className={tile}>
            <CalendarPlus className={icon} aria-hidden />
            Schedule time
          </Link>
        </li>
        <li>
          <Link href="/review" className={tile}>
            <NotebookPen className={icon} aria-hidden />
            Weekly reflection
          </Link>
        </li>
      </ul>
    </nav>
  );
}
