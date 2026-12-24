import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { AreaKey, AreaSummary } from "@/lib/dashboard/areas";
import { FinancesIcon, HealthIcon, PlanIcon, ProgressIcon, type NavIcon } from "@/components/brand/icons";
import { cn } from "@/lib/cn";

const ICONS: Record<AreaKey, NavIcon> = { life: PlanIcon, health: HealthIcon, finances: FinancesIcon, progress: ProgressIcon };

/** One of Home's four life areas: where it stands, two or three numbers, and where they came from. */
export function AreaCard({ area, className, children }: { area: AreaSummary; className?: string; children?: ReactNode }) {
  const Icon = ICONS[area.key];
  return (
    <section aria-labelledby={`area-${area.key}`} className={cn("group relative flex min-h-[188px] flex-col rounded-panel bg-surface-raised p-5 shadow-card transition-shadow duration-(--dur-2) hover:shadow-lift sm:p-6", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={`area-${area.key}`} className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-full bg-surface-2 text-gold-ink">
            <Icon className="size-[18px]" />
          </span>
          <Link href={area.href} className="type-display text-[24px] leading-none after:absolute after:inset-0 after:rounded-panel focus-visible:outline-none">
            {area.title}
          </Link>
        </h2>
        <ArrowUpRight className="size-4 text-muted transition-transform duration-(--dur-2) group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
      </div>
      <p className={cn("mt-4 text-[15px] leading-snug", area.empty && "text-muted")}>{area.headline}</p>
      {area.stats.length ? (
        <dl className="mt-4 grid grid-cols-3 gap-3">
          {area.stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="truncate text-[11px] font-medium uppercase tracking-[0.08em] text-muted">{s.label}</dt>
              <dd className="type-num mt-1 truncate text-[17px] font-semibold">{s.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children}
      <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-[12px] text-muted">
        <span className="truncate">{area.source ?? "Not set up yet"}</span>
        {area.cta ? (
          <Link href={area.cta.href} className="relative z-10 shrink-0 font-semibold text-gold-ink underline decoration-gold/40 underline-offset-4 hover:decoration-current">
            {area.cta.label}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
