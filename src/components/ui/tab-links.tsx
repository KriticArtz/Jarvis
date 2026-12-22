import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * A segmented pill of links (each view keeps its own URL), the concept's
 * "Active · Completed" / "Week · Month · Year" control. The selected segment
 * is a gold-lit chip.
 */
export function TabLinks({ items, label, className }: { items: { href: string; label: React.ReactNode; active: boolean }[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="inline-flex max-w-full overflow-x-auto rounded-full bg-surface-2/80 p-1 shadow-[inset_0_0_0_1px_var(--hairline)] no-scrollbar">
        {items.map((t) => (
          <li key={t.href} className="shrink-0">
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              scroll={false}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium transition-[background-color,color,box-shadow] duration-(--dur-2) ease-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
                t.active ? "tab-active" : "text-muted hover:text-foreground",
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
