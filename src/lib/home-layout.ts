import { z } from "zod";

/*
 * What each person chose to see (profiles.home_layout). Home sections can be
 * hidden; menu tabs can move from the bar into "More". Home and the Advisor
 * always stay, so nothing is ever out of reach. Unknown keys are ignored, so
 * an old saved layout never breaks the page.
 */

export const HOME_SECTIONS = [
  { key: "climb", label: "Your climb", hint: "The mountain for the goal you pick" },
  { key: "today", label: "Today", hint: "Today's tasks, your week and streak" },
  { key: "daily", label: "Daily goals", hint: "Habits you log each day or week" },
  { key: "life", label: "Life", hint: "Plans, routines and calendar" },
  { key: "health", label: "Health", hint: "Sleep, activity and one-tap logging" },
  { key: "finances", label: "Finances", hint: "Budget, savings and accounts" },
  { key: "progress", label: "Progress", hint: "Stage, milestones and reviews" },
  { key: "features", label: "What's ready and what's coming", hint: "The feature list in each area" },
] as const;

export const MENU_TABS = [
  { key: "plan", label: "Life" },
  { key: "health", label: "Health" },
  { key: "finances", label: "Finances" },
  { key: "progress", label: "Progress" },
] as const;

export type HomeSection = (typeof HOME_SECTIONS)[number]["key"];
export type MenuTab = (typeof MENU_TABS)[number]["key"];

const sectionKeys = HOME_SECTIONS.map((s) => s.key) as [HomeSection, ...HomeSection[]];
const tabKeys = MENU_TABS.map((t) => t.key) as [MenuTab, ...MenuTab[]];

export const homeLayoutSchema = z.object({
  hidden: z.array(z.enum(sectionKeys)).max(sectionKeys.length),
  tabs_hidden: z.array(z.enum(tabKeys)).max(tabKeys.length),
});

export type HomeLayout = z.infer<typeof homeLayoutSchema>;

/** Read a stored layout leniently: drop anything unknown, keep the rest. */
export function readHomeLayout(raw: unknown): HomeLayout {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = <T extends string>(v: unknown, allowed: readonly T[]): T[] =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is T => typeof x === "string" && (allowed as readonly string[]).includes(x)))] : [];
  return { hidden: pick(obj.hidden, sectionKeys), tabs_hidden: pick(obj.tabs_hidden, tabKeys) };
}

export function shows(layout: HomeLayout, section: HomeSection): boolean {
  return !layout.hidden.includes(section);
}
