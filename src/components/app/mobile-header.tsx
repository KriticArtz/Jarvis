"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";
import { NotificationsIcon } from "@/components/brand/icons";

/** Pages that open with their own title on phones (no brand header above it). */
const TITLED = ["/dashboard", "/assistant"];

/** Compact brand header on phones, with a way to the notifications; Today opens straight on its greeting instead. */
export function MobileHeader() {
  const pathname = usePathname();
  if (TITLED.includes(pathname)) return null;
  const here = pathname === "/notifications";
  return (
    <header className="flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] md:hidden">
      <Logo href="/dashboard" />
      <Link
        href="/notifications"
        aria-label="Notifications"
        aria-current={here ? "page" : undefined}
        className="-mr-2 flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
      >
        <NotificationsIcon className="size-[22px]" filled={here} />
      </Link>
    </header>
  );
}
