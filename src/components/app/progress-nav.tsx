"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "@/components/ui/tab-links";

const TABS = [
  { href: "/progress", label: "Overview", exact: true },
  { href: "/goals", label: "Goals" },
  { href: "/progress/milestones", label: "Milestones" },
  { href: "/review", label: "Weekly review" },
  { href: "/progress/reviews", label: "Monthly & annual" },
];

/** Sub-navigation inside Progress: overview, goals, saved milestones and the reviews. */
export function ProgressNav() {
  const pathname = usePathname();
  return (
    <TabLinks
      label="Progress"
      className="mb-6"
      items={TABS.map((t) => ({ href: t.href, label: t.label, active: t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`) }))}
    />
  );
}
