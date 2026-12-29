/**
 * Six destinations: Home, the Advisor, and the four life areas Home is built
 * around (Life, Health, Finances, Progress). Deeper features live inside an
 * area instead of getting a tab each. Existing routes are kept: Life is /plan
 * (with /calendar and routines); Progress gathers /progress, goals (/goals)
 * and reviews (/review); Finances is /money (/finances redirects there).
 * Alerts and Settings sit outside the six, at the foot of the rail.
 */
export type NavKey = "today" | "plan" | "advisor" | "health" | "finances" | "progress" | "notifications" | "settings";

export interface NavEntry {
  key: NavKey;
  href: string;
  label: string;
  match: string[];
}

export const NAV: NavEntry[] = [
  { key: "today", href: "/dashboard", label: "Home", match: ["/dashboard"] },
  { key: "advisor", href: "/assistant", label: "Advisor", match: ["/assistant"] },
  { key: "plan", href: "/plan", label: "Life", match: ["/plan", "/calendar"] },
  { key: "health", href: "/health", label: "Health", match: ["/health"] },
  { key: "finances", href: "/money", label: "Finances", match: ["/money", "/finances"] },
  { key: "progress", href: "/progress", label: "Progress", match: ["/progress", "/goals", "/review"] },
];

/** Reminders and what Arovenna sent: next to Settings, outside the seven. */
export const NOTIFICATIONS_NAV: NavEntry = { key: "notifications", href: "/notifications", label: "Alerts", match: ["/notifications"] };

export const SETTINGS_NAV: NavEntry = { key: "settings", href: "/settings", label: "Settings", match: ["/settings"] };

/** Phones show four destinations in the tab bar; Health, Finances, Alerts and Settings live in the "More" sheet (and on Home). */
export const MOBILE_TABS: NavKey[] = ["today", "plan", "advisor", "progress"];

/** Which tabs fill the phone bar when some are moved out (Customize on Home): the first four kept, in this order. */
export const MOBILE_PRIORITY: NavKey[] = ["today", "plan", "advisor", "progress", "health", "finances"];

export function isActivePath(pathname: string, match: string[]): boolean {
  return match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

/** The destination a pathname belongs to, or null (e.g. a public page). */
export function activeNav(pathname: string): NavKey | null {
  return [...NAV, NOTIFICATIONS_NAV, SETTINGS_NAV].find((n) => isActivePath(pathname, n.match))?.key ?? null;
}

/**
 * The phone tab bar's contents: the first four kept tabs (MOBILE_PRIORITY
 * order), then everything else under More (other tabs, moved-out tabs,
 * Alerts, Settings). Used by the native tab bar in the phone app.
 */
export function phoneTabs(hidden: readonly string[] = []): { tabs: NavEntry[]; more: NavEntry[] } {
  const kept = NAV.filter((n) => !hidden.includes(n.key));
  const barKeys = MOBILE_PRIORITY.filter((k) => kept.some((n) => n.key === k)).slice(0, 4);
  const tabs = barKeys.map((k) => kept.find((n) => n.key === k)!);
  const more = [...kept.filter((n) => !barKeys.includes(n.key)), ...NAV.filter((n) => hidden.includes(n.key)), NOTIFICATIONS_NAV, SETTINGS_NAV];
  return { tabs, more };
}
