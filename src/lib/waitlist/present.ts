/** Presentation helpers for the owner dashboard. Pure functions, unit-tested. */

/** Where on the site a person joined, as the owner reads it. */
export const SOURCE_LABELS: Record<string, string> = {
  nav: "Navigation bar",
  hero: "Homepage hero",
  summit: "Summit section",
  page: "Early-access page",
};

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}

const MILESTONES = [10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000];

/** The next round-number milestone above the current total, and the one before it (for progress). */
export function nextMilestone(total: number): { target: number; previous: number; progress: number } {
  const target = MILESTONES.find((m) => m > total) ?? Math.ceil((total + 1) / 100_000) * 100_000;
  const idx = MILESTONES.indexOf(target);
  const previous = idx > 0 ? MILESTONES[idx - 1] : 0;
  return { target, previous, progress: Math.min(1, Math.max(0, (total - previous) / (target - previous))) };
}

/** Week-over-week change, or null when there is nothing to compare against. */
export function weekChange(current: number, previous: number): { direction: "up" | "down" | "flat"; text: string } | null {
  if (current === 0 && previous === 0) return null;
  if (previous === 0) return { direction: "up", text: "new this week" };
  const diff = current - previous;
  if (diff === 0) return { direction: "flat", text: "same as last week" };
  const pct = Math.round((Math.abs(diff) / previous) * 100);
  return { direction: diff > 0 ? "up" : "down", text: `${pct}% ${diff > 0 ? "more" : "fewer"} than last week` };
}

/** "Just now", "5 min ago", "3 h ago", "Yesterday", "4 days ago", or a date. */
export function relativeTime(iso: string, now: Date = new Date(), timeZone = "UTC"): string {
  const ms = now.getTime() - new Date(iso).getTime();
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone });
}

/** One or two letters for an avatar: the first name's initial, else the email's first letter. */
export function initials(firstName: string | null, email: string): string {
  const name = firstName?.trim();
  if (name) {
    const parts = name.split(/\s+/);
    return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
  }
  return (email[0] ?? "?").toUpperCase();
}
