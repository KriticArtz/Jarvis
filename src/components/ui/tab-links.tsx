import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * A row of pill links (each view keeps its own URL), styled like the landing
 * page's tour tabs: outlined pills, the selected one filled forest.
 */
export function TabLinks({ items, label, className }: { items: { href: string; label: React.ReactNode; active: boolean }[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex max-w-full gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {items.map((t) => (
          <li key={t.href} className="shrink-0">
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              scroll={false}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[14px] font-medium transition-[background-color,color,border-color] duration-(--dur-2) ease-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
                t.active ? "tab-active border-transparent" : "border-line bg-surface text-muted hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
