import Link from "next/link";
import { ArrowUpRight, Banknote, CalendarDays, HeartPulse, Bell, Sparkles } from "lucide-react";
import { AVAILABILITY_LABEL, type IntegrationArea, type PlannedIntegration } from "@/lib/integrations/catalog";
import { cn } from "@/lib/cn";

const AREA_ICON: Record<IntegrationArea, typeof CalendarDays> = {
  calendar: CalendarDays,
  health: HeartPulse,
  banking: Banknote,
  ai: Sparkles,
  notifications: Bell,
};

/** Real state for one integration, decided by the caller from actual connection rows. */
export type LiveState = "connected" | "needs_attention" | null;

/**
 * Integrations with honest states. "Connected" and "Needs attention" show
 * only when the caller passes a real connection for that key; everything
 * else is the catalogue's availability: Connect account, Setup required,
 * Coming soon, or the app it comes through.
 */
export function IntegrationList({ items, live = {}, className }: { items: PlannedIntegration[]; live?: Record<string, LiveState>; className?: string }) {
  return (
    <ul className={cn("grid gap-2.5 sm:grid-cols-2", className)}>
      {items.map((i) => {
        const Icon = AREA_ICON[i.area];
        const state = live[i.key] ?? null;
        return (
          <li key={i.key} className="flex items-start gap-3 rounded-[20px] bg-surface-2/60 p-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-surface text-gold-ink shadow-card" aria-hidden>
              <Icon className="size-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="text-[14.5px] font-medium">{i.name}</p>
                <StateChip state={state} availability={i.availability} system={i.system} />
              </div>
              <p className="mt-0.5 text-[13px] leading-snug text-muted">{i.description}</p>
              {i.note ? <p className="mt-0.5 text-[12.5px] text-subtle">{i.note}</p> : null}
              {i.href && (state || i.availability === "available") ? (
                <Link href={i.href} className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
                  {state ? "Manage" : "Connect"} <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function StateChip({ state, availability, system }: { state: LiveState; availability: PlannedIntegration["availability"]; system?: boolean }) {
  const [label, tone] =
    state === "connected"
      ? ["Connected", "bg-success-soft text-success"]
      : state === "needs_attention"
        ? ["Needs attention", "bg-warning-soft text-warning"]
        : availability === "available"
          ? system
            ? ["Available", "bg-success-soft text-success"]
            : ["Not connected", "bg-surface text-muted"]
          : availability === "setup_required"
            ? [AVAILABILITY_LABEL.setup_required, "bg-warning-soft text-warning"]
            : availability === "coming_soon"
              ? [AVAILABILITY_LABEL.coming_soon, "bg-gold-soft text-gold-ink"]
              : [AVAILABILITY_LABEL.via, "bg-surface text-muted"];
  return <span className={cn("inline-flex h-5 items-center rounded-full px-2 text-[11px] font-semibold", tone)}>{label}</span>;
}
