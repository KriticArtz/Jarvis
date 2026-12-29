"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { inShell, onShellMessage, postToShell, type ShellTab } from "@/lib/shell";
import { isActivePath, phoneTabs, type NavEntry } from "@/lib/ui/navigation";

/**
 * Inside the phone app: hands the tab bar to the native layer (which draws
 * the same tabs natively) and lets native taps and notifications navigate
 * here without a reload. In a browser it does nothing.
 */
export function ShellBridge({ hiddenTabs = [] }: { hiddenTabs?: readonly string[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const hiddenKey = hiddenTabs.join(",");

  useEffect(() => {
    if (!inShell()) return;
    // The layout's inline script sets this before paint on a full load; an
    // in-page navigation from a public page (login, demo) skips that script.
    document.documentElement.dataset.shell = "";
    const { tabs, more } = phoneTabs(hiddenKey ? hiddenKey.split(",") : []);
    const toTab = (n: NavEntry): ShellTab => ({ key: n.key, label: n.label, href: n.href, active: isActivePath(pathname, n.match) });
    postToShell({ type: "nav", tabs: tabs.map(toTab), more: more.map(toTab) });
  }, [pathname, hiddenKey]);

  useEffect(() => {
    if (!inShell()) return;
    return onShellMessage((m) => {
      if (m.type === "navigate" && m.href.startsWith("/") && !m.href.startsWith("//")) router.push(m.href);
    });
  }, [router]);

  return null;
}
