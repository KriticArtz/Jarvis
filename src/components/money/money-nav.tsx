"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "@/components/ui/tab-links";

const TABS = [
  { href: "/money", label: "Overview", exact: true },
  { href: "/money/recurring", label: "Recurring", exact: false },
  { href: "/money/transactions", label: "Transactions", exact: false },
];

/** Views inside Finances: the overview, recurring payments and transactions. */
export function MoneyNav() {
  const pathname = usePathname();
  return (
    <TabLinks
      label="Finances"
      className="mb-8"
      items={TABS.map((t) => ({ href: t.href, label: t.label, active: t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`) }))}
    />
  );
}
