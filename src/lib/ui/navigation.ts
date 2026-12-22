/**
 * The seven primary destinations and which URLs belong to each. Existing
 * routes are kept: Plan gathers /plan and /calendar; Progress gathers
 * /progress and the weekly review (/review); Finances is /money (and its
 * sub-pages; /finances redirects there). Notifications and Settings sit outside the seven, at the foot of the rail.
 */
export type NavKey = "today" | "goals" | "plan" | "advisor" | "health" | "finances" | "progress" | "notifications" | "settings";

export interface NavEntry {
  key: NavKey;
  href: string;
  label: string;
  match: string[];
}

export const NAV: NavEntry[] = [
  { key: "today", href: "/dashboard", label: "Today", match: ["/dashboard"] },
  { key: "goals", href: "/goals", label: "Goals", match: ["/goals"] },
  { key: "plan", href: "/plan", label: "Plan", match: ["/plan", "/calendar"] },
  { key: "advisor", href: "/assistant", label: "Advisor", match: ["/assistant"] },
  { key: "health", href: "/health", label: "Health", match: ["/health"] },
  { key: "finances", href: "/money", label: "Finances", match: ["/money", "/finances"] },
  { key: "progress", href: "/progress", label: "Progress", match: ["/progress", "/review"] },
];

/** Reminders and what Arovenna sent: next to Settings, outside the seven. */
export const NOTIFICATIONS_NAV: NavEntry = { key: "notifications", href: "/notifications", label: "Alerts", match: ["/notifications"] };

export const SETTINGS_NAV: NavEntry = { key: "settings", href: "/settings", label: "Settings", match: ["/settings"] };

/** Phones show four destinations in the tab bar; the rest live in the "More" sheet. */
export const MOBILE_TABS: NavKey[] = ["today", "goals", "plan", "advisor"];

export function isActivePath(pathname: string, match: string[]): boolean {
  return match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

/** The destination a pathname belongs to, or null (e.g. a public page). */
export function activeNav(pathname: string): NavKey | null {
  return [...NAV, NOTIFICATIONS_NAV, SETTINGS_NAV].find((n) => isActivePath(pathname, n.match))?.key ?? null;
}
