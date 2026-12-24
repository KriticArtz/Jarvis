import Link from "next/link";
import type { PlannedIntegration } from "@/lib/integrations/catalog";
import { StatusPill, type Status } from "./coming-soon";

/*
 * Everything Arovenna does or will do, in one place, with each part's real
 * state: Ready (built in), Connected (a real connection exists), Ready to
 * connect, Setup required (this server lacks keys) or Coming soon. Nothing
 * here is ever marked connected without a connection behind it.
 */

export interface EverythingItem {
  name: string;
  status: Status;
  href?: string;
}

export interface EverythingGroup {
  title: string;
  line: string;
  items: EverythingItem[];
}

export function catalogStatus(i: PlannedIntegration, connected: boolean): Status {
  if (connected) return "connected";
  if (i.system) return i.availability === "available" ? "ready" : "coming_soon";
  // "Setup required" means this server lacks keys: to the person, that is still coming.
  return { available: "connect", setup_required: "coming_soon", coming_soon: "coming_soon", via: "via" }[i.availability] as Status;
}

export function Everything({ groups, isDemo }: { groups: EverythingGroup[]; isDemo: boolean }) {
  return (
    <section aria-labelledby="everything-title" className="paper rounded-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="everything-title" className="type-display text-[26px] leading-tight">
          Everything in Arovenna
        </h2>
        <p className="text-[13px] text-muted">{isDemo ? "In this demo nothing is connected; areas use sample data." : "What's ready now, what you can connect, and what's coming."}</p>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 2xl:grid-cols-3">
        {groups.map((g) => (
          <div key={g.title} className="min-w-0">
            <h3 className="text-[14px] font-semibold">{g.title}</h3>
            <p className="mt-0.5 text-[12px] leading-snug text-muted">{g.line}</p>
            <ul className="mt-2.5 flex flex-col">
              {g.items.map((it) => (
                <li key={it.name} className="flex min-h-9 items-center justify-between gap-3 border-t border-hairline py-1.5 first:border-t-0">
                  {it.href ? (
                    <Link href={it.href} className="truncate text-[13px] hover:text-gold-ink">
                      {it.name}
                    </Link>
                  ) : (
                    <span className="truncate text-[13px] text-foreground/85">{it.name}</span>
                  )}
                  <StatusPill status={it.status} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** One area's features on Home, each with its real state. Sits inside an area card. */
export function FeatureList({ items, label }: { items: EverythingItem[]; label: string }) {
  return (
    <ul aria-label={label} className="relative z-10 mt-4 flex flex-col border-t border-hairline">
      {items.map((it) => (
        <li key={it.name} className="flex min-h-9 items-center justify-between gap-3 border-b border-hairline py-1 last:border-b-0">
          {it.href ? (
            <Link href={it.href} className="min-w-0 truncate text-[13px] hover:text-gold-ink">
              {it.name}
            </Link>
          ) : (
            <span className="min-w-0 truncate text-[13px] text-foreground/80">{it.name}</span>
          )}
          <StatusPill status={it.status} />
        </li>
      ))}
    </ul>
  );
}
