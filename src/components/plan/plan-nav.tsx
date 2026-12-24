"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "@/components/ui/tab-links";

const TABS = [
  { href: "/plan", label: "Week" },
  { href: "/calendar", label: "Calendar" },
  { href: "/plan/day", label: "Plan my day" },
  { href: "/plan/routines", label: "Routines" },
];

/** Life's views: the week's tasks, the calendar, the day planner, and recurring routines. */
export function PlanNav({ className = "mb-6" }: { className?: string }) {
  const pathname = usePathname();
  return <TabLinks label="Life" className={className} items={TABS.map((t) => ({ ...t, active: pathname === t.href }))} />;
}
