"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CalendarPlus, Check, Share, Smartphone } from "lucide-react";
import { cn } from "@/lib/cn";

/*
 * Small pieces of The Ascent that make the first minute land:
 *   PlanBuilding  while the plan is drafted, what Arovenna is weighing (only
 *                 the person's real answers, ticked off as it works)
 *   HoldToCommit  "Let's Begin" as a short press-and-hold: a deliberate yes
 *   CalendarHold  the first step as an event in their own calendar, the cue
 *                 that brings them back tomorrow (a file they add; nothing is
 *                 written to a calendar for them)
 *   InstallHint   on phones, how to put Arovenna on the Home Screen
 */

export function PlanBuilding({ items }: { items: string[] }) {
  const [n, setN] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);
  useEffect(() => {
    const t = window.setInterval(() => setN((k) => Math.min(items.length, k + 1)), 420);
    return () => window.clearInterval(t);
  }, [items.length]);
  return (
    <div ref={box} role="status" aria-live="polite" className="rounded-tile border border-line bg-surface/80 p-4 backdrop-blur">
      <p className="flex items-center gap-2 text-[14px] font-semibold">
        <span className="ascent-thinking" aria-hidden /> Building your plan
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {items.map((it, i) => (
          <li key={it} className={cn("flex items-start gap-2.5 text-[14px] transition-opacity duration-(--dur-3)", i < n ? "opacity-100" : "opacity-35")}>
            <span className={cn("mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border", i < n ? "border-transparent bg-gold text-accent-foreground" : "border-line")}>
              {i < n ? <Check className="size-3" strokeWidth={3} aria-hidden /> : null}
            </span>
            <span className="min-w-0">{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const HOLD_MS = 1100;

/** Press and hold to commit. A keyboard press (Enter or Space) commits at once. */
export function HoldToCommit({ onCommit, disabled, pending, label, className }: { onCommit: () => void; disabled?: boolean; pending?: boolean; label: string; className?: string }) {
  const [p, setP] = useState(0);
  const raf = useRef(0);
  const t0 = useRef(0);
  const fired = useRef(false);

  const stop = () => {
    cancelAnimationFrame(raf.current);
    if (!fired.current) setP(0);
  };
  const startHold = () => {
    if (disabled || pending) return;
    fired.current = false;
    t0.current = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0.current) / HOLD_MS);
      setP(k);
      if (k < 1) raf.current = requestAnimationFrame(tick);
      else {
        fired.current = true;
        navigator.vibrate?.(18);
        onCommit();
      }
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <button
      type="button"
      disabled={disabled || pending}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        startHold();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // detail 0: Enter or Space on the keyboard.
        if (e.detail === 0 && !disabled && !pending) onCommit();
      }}
      className={cn(
        "ascent-primary relative mt-8 inline-flex h-[54px] w-full touch-none select-none items-center justify-center gap-2 overflow-hidden rounded-full text-[16px] font-semibold transition-[transform,opacity] duration-(--dur-2) ease-soft active:scale-[0.98] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
        className,
      )}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 bg-[color-mix(in_oklab,var(--accent-foreground)_22%,transparent)]" style={{ width: `${p * 100}%` }} />
      <span className="relative">{pending ? "Setting up your plan…" : p > 0 && p < 1 ? "Keep holding…" : label}</span>
    </button>
  );
}

function icsStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
const icsText = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** The first step as a calendar event the person adds themselves (.ics works in Apple, Google and Outlook). */
export function CalendarHold({ title, at, minutes = 30 }: { title: string; at: Date; minutes?: number }) {
  const [added, setAdded] = useState(false);
  const add = () => {
    const end = new Date(at.getTime() + minutes * 60_000);
    const body = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Arovenna//First step//EN",
      "BEGIN:VEVENT",
      `UID:${icsStamp(at)}-first-step@arovenna.com`,
      `DTSTAMP:${icsStamp(new Date())}`,
      `DTSTART:${icsStamp(at)}`,
      `DTEND:${icsStamp(end)}`,
      `SUMMARY:${icsText(title)}`,
      `DESCRIPTION:${icsText("Your first step with Arovenna. Tick it off on your Home when it's done.")}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT10M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsText(title)}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "arovenna-first-step.ics";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setAdded(true);
  };
  const when = new Intl.DateTimeFormat(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" }).format(at);
  return (
    <button type="button" onClick={add} className="ascent-choice flex min-h-14 w-full items-center gap-3 rounded-tile px-4 py-3 text-left">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-ink">{added ? <Check className="size-4" strokeWidth={3} aria-hidden /> : <CalendarPlus className="size-4" aria-hidden />}</span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold">{added ? "Calendar file downloaded" : "Put it in my calendar"}</span>
        <span className="block text-[12.5px] text-muted">{added ? "Open it to add the event, with a reminder 10 minutes before." : `${when}, with a reminder. Works with Apple, Google and Outlook.`}</span>
      </span>
    </button>
  );
}

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const noop = () => () => {};
const platform = () => {
  const ua = navigator.userAgent;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "other";
};

/** On phones: put Arovenna on the Home Screen (Android's own prompt, or the two taps on iPhone). */
export function InstallHint() {
  const os = useSyncExternalStore(noop, platform, () => "other");
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  if (os === "installed" || os === "other" || done) return null;
  if (os === "android" && !evt) return null;
  return (
    <div className="flex items-start gap-3 rounded-tile border border-line bg-surface p-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-ink">
        <Smartphone className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 text-[13.5px] leading-snug">
        <p className="font-semibold">Keep Arovenna one tap away</p>
        {os === "ios" ? (
          <p className="mt-1 text-muted">
            Tap <Share className="inline size-3.5 align-[-2px]" aria-label="Share" /> in Safari, then <span className="font-medium text-foreground">Add to Home Screen</span>.
          </p>
        ) : (
          <button
            type="button"
            onClick={async () => {
              await evt?.prompt();
              const choice = await evt?.userChoice;
              if (choice?.outcome === "accepted") setDone(true);
            }}
            className="mt-1.5 inline-flex min-h-10 items-center rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground"
          >
            Add to Home Screen
          </button>
        )}
      </div>
    </div>
  );
}
