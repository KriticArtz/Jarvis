import Link from "next/link";
import { Flame } from "lucide-react";
import type { Climb } from "@/lib/progress/climb";
import { STAGES } from "@/lib/progress/climb";
import { cn } from "@/lib/cn";
import { Mountain } from "./mountain";

/** Current streak, as on the concept's Today header. Says nothing it can't back up. */
export function StreakChip({ streak, className }: { streak: number; className?: string }) {
  const label = streak === 0 ? "No streak yet" : `${streak}-day streak`;
  return (
    <span
      className={cn("inline-flex h-8 items-center gap-1.5 rounded-full bg-gold-soft px-3 text-[13px] font-semibold text-gold-ink frame-gold", className)}
      title="Consecutive days with a finished task or logged progress"
    >
      <span className="type-num">{streak}</span>
      <Flame className="size-4" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** The four stages as a quiet stepper, the current one lit. */
export function StageTrack({ stage, className }: { stage: number; className?: string }) {
  return (
    <ol className={cn("grid grid-cols-4 gap-1.5", className)} aria-label="Stages of the climb">
      {STAGES.map((s, i) => (
        <li key={s.key} aria-current={i === stage ? "step" : undefined} className="min-w-0">
          <span className={cn("block h-1 rounded-full transition-colors duration-(--dur-4)", i <= stage ? "bg-brand-gradient" : "bg-[color-mix(in_oklab,var(--foreground)_14%,transparent)]")} />
          <span className={cn("mt-1.5 block truncate text-[11px]", i === stage ? "font-semibold text-foreground" : "text-muted")}>{s.name}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The mountain as a panel: where the user is on their climb, what got them
 * there (active days), and what the next stage asks of them.
 */
export function ClimbPanel({ climb, href = "/progress", className, children }: { climb: Climb; href?: string | null; className?: string; children?: React.ReactNode }) {
  const next = climb.toNext != null && climb.nextName ? `${climb.toNext} more active ${climb.toNext === 1 ? "day" : "days"} to ${climb.nextName}` : "You've reached the summit of your month.";
  const body = (
    <>
      <Mountain altitude={climb.altitude} id="climb" />
      <div className="flex min-h-[230px] flex-col justify-between gap-6 p-5 sm:min-h-[260px] sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="type-eyebrow text-gold-ink">Your climb</p>
            <p className="type-display mt-1 text-[30px] leading-none sm:text-[34px]">{climb.stageName}</p>
            <p className="mt-2 max-w-[34ch] text-[14px] leading-snug text-muted">{climb.stageLine}</p>
          </div>
          {children}
        </div>
        <div className="rounded-tile bg-[color-mix(in_oklab,var(--surface-raised)_52%,transparent)] p-3.5 shadow-[inset_0_0_0_1px_var(--hairline)] backdrop-blur-[6px]">
          <div className="mb-2.5 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="font-semibold">
              <span className="type-num">{climb.activeDays}</span> active {climb.activeDays === 1 ? "day" : "days"} <span className="font-normal text-muted">in the last 4 weeks</span>
            </span>
          </div>
          <StageTrack stage={climb.stage} />
          <p className="mt-2.5 text-[12.5px] text-muted">{next}</p>
        </div>
      </div>
    </>
  );
  if (!href) return <section className={cn("vista", className)}>{body}</section>;
  return (
    <Link href={href} className={cn("vista block transition-transform duration-(--dur-3) ease-soft hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring", className)}>
      {body}
    </Link>
  );
}
