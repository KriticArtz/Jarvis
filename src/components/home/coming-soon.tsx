import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * Where a planned feature's information will go, before it can arrive: the
 * shape of the finished view, drawn as empty outlines with labels and no
 * numbers, under an honest status ("Coming soon", "Connect", "Setup
 * required"). Never shows values, so it can't be mistaken for data.
 */

export type Status = "coming_soon" | "connect" | "setup_required" | "connected" | "sample" | "ready" | "via";

export function StatusPill({ status, className }: { status: Status; className?: string }) {
  const label = { coming_soon: "Coming soon", connect: "Ready to connect", setup_required: "Setup required", connected: "Connected", sample: "Sample data", ready: "Ready", via: "Through another app" }[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
        status === "connected" || status === "ready" ? "bg-success-soft text-success" : status === "connect" ? "bg-gold/15 text-gold-ink" : "bg-surface-2 text-muted",
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", status === "connected" || status === "ready" ? "bg-success" : status === "connect" ? "bg-gold" : "bg-muted/60")} aria-hidden />
      {label}
    </span>
  );
}

/** An outline of a finished view: labelled, empty slots. */
export function PreviewFrame({ title, status, children, note, className }: { title: string; status: Parameters<typeof StatusPill>[0]["status"]; children: ReactNode; note?: ReactNode; className?: string }) {
  return (
    <div className={cn("relative z-10 mt-4 rounded-2xl border border-dashed border-hairline p-3.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold">{title}</p>
        <StatusPill status={status} />
      </div>
      <div className="mt-3" aria-hidden>
        {children}
      </div>
      {note ? <p className="mt-3 text-[12px] leading-snug text-muted">{note}</p> : null}
    </div>
  );
}

/** A labelled empty slot: the label, then a faint bar where the value will be. */
export function Slot({ label, wide }: { label: string; wide?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[10px] font-medium uppercase tracking-[0.08em] text-muted/80">{label}</p>
      <div className={cn("mt-1.5 h-2.5 rounded-full bg-surface-2", wide ? "w-full" : "w-3/4")} />
    </div>
  );
}

/** Bank accounts, before a bank is connected: balances, spending by category, bills. */
export function BankPreview({ status }: { status: "coming_soon" | "connect" | "setup_required" }) {
  return (
    <PreviewFrame
      title="Bank accounts"
      status={status}
      note={
        status === "connect"
          ? "Connect read-only to see balances, spending and upcoming bills here."
          : "Balances, spending by category and upcoming bills will appear here. Your savings goals and budget already work."
      }
    >
      <div className="flex items-center gap-3.5">
        <svg viewBox="0 0 40 40" className="size-14 shrink-0">
          <circle cx="20" cy="20" r="15" fill="none" stroke="var(--surface-2)" strokeWidth="6" />
          <circle cx="20" cy="20" r="15" fill="none" stroke="var(--hairline)" strokeWidth="6" strokeDasharray="30 64" transform="rotate(-90 20 20)" />
          <circle cx="20" cy="20" r="15" fill="none" stroke="var(--hairline)" strokeOpacity="0.6" strokeWidth="6" strokeDasharray="18 76" strokeDashoffset="-32" transform="rotate(-90 20 20)" />
        </svg>
        <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2.5">
          <Slot label="Balances" />
          <Slot label="Spent this month" />
          <Slot label="Upcoming bills" />
          <Slot label="Budget left" />
        </div>
      </div>
    </PreviewFrame>
  );
}

/** Health from a phone or watch, before the phone app is connected. */
export function DevicePreview() {
  return (
    <PreviewFrame title="Steps, sleep and workouts from your phone" status="connect" note="Apple Health and Health Connect sync through the Arovenna phone app. Until then, log by hand above.">
      <div className="flex h-12 items-end gap-1.5">
        {[40, 62, 35, 78, 55, 68, 30].map((h, i) => (
          <div key={i} className="flex-1 rounded-t-md bg-surface-2" style={{ height: `${h}%` }} />
        ))}
      </div>
    </PreviewFrame>
  );
}

/** The calendar, before one is connected. */
export function CalendarPreview({ status }: { status: "coming_soon" | "connect" | "setup_required" }) {
  return (
    <PreviewFrame title="Your calendar" status={status} note={status === "connect" ? "Connect Google Calendar so plans fit around what's booked." : "Meetings and events will sit beside your tasks here."}>
      <div className="flex flex-col gap-1.5">
        {["w-2/3", "w-1/2", "w-3/4"].map((w, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-9 text-[10px] text-muted/70">{["9 AM", "1 PM", "4 PM"][i]}</span>
            <div className={cn("h-2.5 rounded-full bg-surface-2", w)} />
          </div>
        ))}
      </div>
    </PreviewFrame>
  );
}

/** The demo's spending at a glance: simulated in memory, labelled, never stored. */
export function SimulatedFinanceMini({ spent, budget, left, categories }: { spent: string; budget: string | null; left: string | null; categories: { label: string; pct: number; over: boolean }[] }) {
  return (
    <div className="relative z-10 mt-4 rounded-2xl border border-dashed border-gold/50 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold">This month&apos;s spending</p>
        <span className="rounded-full border border-gold/60 px-2.5 py-0.5 text-[11px] font-semibold text-gold-ink">Simulated · no bank</span>
      </div>
      <dl className="type-num mt-3 grid grid-cols-3 gap-3">
        <div>
          <dt className="text-[10px] uppercase tracking-[0.08em] text-muted">Spent</dt>
          <dd className="mt-0.5 text-[16px] font-semibold">{spent}</dd>
        </div>
        {budget ? (
          <div>
            <dt className="text-[10px] uppercase tracking-[0.08em] text-muted">Budget</dt>
            <dd className="mt-0.5 text-[16px] font-semibold">{budget}</dd>
          </div>
        ) : null}
        {left ? (
          <div>
            <dt className="text-[10px] uppercase tracking-[0.08em] text-muted">Left</dt>
            <dd className="mt-0.5 text-[16px] font-semibold">{left}</dd>
          </div>
        ) : null}
      </dl>
      <ul className="mt-3 flex flex-col gap-2">
        {categories.map((c) => (
          <li key={c.label} className="text-[12px]">
            <div className="flex justify-between gap-2">
              <span>{c.label}</span>
              <span className="type-num text-muted">{Math.round(c.pct)}%</span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-2">
              <div className={cn("h-full rounded-full", c.over ? "bg-danger" : "bg-gold")} style={{ width: `${Math.min(100, c.pct)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
