"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SetupItem {
  key: string;
  title: string;
  body: string;
  href: string;
  done: boolean;
}

const KEY = "arovenna:setup-hidden";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
};
const read = () => {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * The deeper, optional part of The Ascent: a short list of things that make
 * Arovenna more useful (routines, calendar, health, money, check-ins,
 * appearance, the Advisor). Every item reflects real state and links to
 * where it's done; nothing is required, and the card can be put away.
 */
export function SetupChecklist({ items }: { items: SetupItem[] }) {
  const hidden = useSyncExternalStore(subscribe, read, () => true);
  const left = items.filter((i) => !i.done);
  if (hidden || !left.length) return null;
  const done = items.length - left.length;
  const hide = () => {
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {}
    listeners.forEach((fn) => fn());
  };
  return (
    <section aria-labelledby="setup-title" className="rounded-panel bg-surface-raised p-5 shadow-card frame-gold sm:p-6">
      <div className="mb-1 flex items-start justify-between gap-3">
        <div>
          <p className="type-eyebrow text-gold-ink">Optional · 2–10 minutes</p>
          <h2 id="setup-title" className="type-display mt-1 text-[26px] leading-tight">
            Make Arovenna yours
          </h2>
        </div>
        <button type="button" onClick={hide} aria-label="Hide setup suggestions" className="-mr-2 -mt-1 flex size-10 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <p className="mb-4 text-[14px] text-muted">
        {done} of {items.length} done. Pick any; skip the rest.
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.key}>
            <Link
              href={i.href}
              className={cn(
                "group flex h-full items-start gap-3 rounded-tile p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
                i.done ? "bg-transparent" : "bg-surface-2/70 hover:bg-surface-2",
              )}
            >
              <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full", i.done ? "bg-accent text-accent-foreground" : "border border-line")}>
                {i.done ? <Check className="size-3" strokeWidth={3} aria-hidden /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[14.5px] font-semibold", i.done && "text-muted")}>
                  {i.title}
                  {i.done ? <span className="sr-only"> (done)</span> : null}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-muted">{i.body}</span>
              </span>
              {!i.done ? <ChevronRight className="mt-0.5 size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" aria-hidden /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
