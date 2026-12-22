"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "@/components/ui/tab-links";
import { isActivePath } from "@/lib/ui/navigation";

const TABS = [
  { href: "/progress", label: "Overview", match: ["/progress"] },
  { href: "/review", label: "Weekly review", match: ["/review"] },
];

/** Sub-navigation inside Progress: the overview and the weekly review. */
export function ProgressNav() {
  const pathname = usePathname();
  return <TabLinks label="Progress" className="mb-6" items={TABS.map((t) => ({ href: t.href, label: t.label, active: isActivePath(pathname, t.match) }))} />;
}
