import { z } from "zod";

/*
 * The Ascent's first plan: from a few chosen focus areas and a goal in the
 * person's own words, a measurable goal, a realistic first action, a routine,
 * this week's priority and why. The advisor drafts it with AI when it is
 * configured; without AI (or if the model fails) the rules below draft it.
 * Either way the person accepts, edits or asks for another first action, and
 * only what they accept is saved.
 */

export const FOCUS_OPTIONS = [
  { key: "growth", label: "Personal growth" },
  { key: "fitness", label: "Fitness and health" },
  { key: "career", label: "Career and education" },
  { key: "finances", label: "Financial stability" },
  { key: "productivity", label: "Productivity and organization" },
  { key: "relationships", label: "Relationships and personal life" },
  { key: "habits", label: "Building better habits" },
  { key: "other", label: "Something else" },
] as const;

export type FocusKey = (typeof FOCUS_OPTIONS)[number]["key"];
export const FOCUS_KEYS = FOCUS_OPTIONS.map((f) => f.key) as [FocusKey, ...FocusKey[]];

export const TIMELINE_OPTIONS = [
  { key: "30d", label: "Within 30 days", days: 30 },
  { key: "90d", label: "Within 90 days", days: 90 },
  { key: "6m", label: "Within six months", days: 182 },
  { key: "1y", label: "Within a year", days: 365 },
  { key: "none", label: "No specific deadline", days: null },
] as const;

export type TimelineKey = (typeof TIMELINE_OPTIONS)[number]["key"];
export const TIMELINE_KEYS = TIMELINE_OPTIONS.map((t) => t.key) as [TimelineKey, ...TimelineKey[]];

export function timelineDays(key: TimelineKey): number | null {
  return TIMELINE_OPTIONS.find((t) => t.key === key)?.days ?? null;
}

const timeHHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const planGoalSchema = z.object({
  title: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(40),
  goal_type: z.enum(["recurring", "one_time"]),
  target_value: z.number().positive().max(1_000_000).nullable(),
  target_unit: z.string().trim().max(24).nullable(),
  period: z.enum(["day", "week", "month"]).nullable(),
});

export const firstPlanSchema = z.object({
  focus: z.enum(FOCUS_KEYS),
  goal: planGoalSchema,
  milestones: z.array(z.string().trim().min(1).max(140)).min(1).max(3),
  firstAction: z.object({ title: z.string().trim().min(1).max(200), minutes: z.number().int().min(5).max(240).nullable() }),
  habit: z.object({
    title: z.string().trim().min(1).max(120),
    days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    time: timeHHMM,
  }),
  weeklyPriority: z.string().trim().min(1).max(200),
  support: z.array(z.string().trim().min(1).max(160)).min(1).max(3),
  why: z.string().trim().min(1).max(600),
  /** Other goals the person mentioned, offered as extra goals (up to two). */
  alsoGoals: z.array(planGoalSchema).max(2),
  source: z.enum(["ai", "rules"]),
});

export type FirstPlan = z.infer<typeof firstPlanSchema>;
export type PlanGoal = z.infer<typeof planGoalSchema>;

export interface PlanRequest {
  focus: FocusKey[];
  text: string;
  timeline: TimelineKey;
  /** First actions already suggested, so "another suggestion" brings a new one. */
  avoid?: string[];
}

interface Template {
  goal: PlanGoal;
  measure: string;
  actions: { title: string; minutes: number | null }[];
  habit: FirstPlan["habit"];
  weeklyPriority: string;
  support: string[];
  why: string;
}

const TEMPLATES: Record<FocusKey, Template> = {
  fitness: {
    goal: { title: "Work out three times a week", category: "fitness", goal_type: "recurring", target_value: 3, target_unit: "workouts", period: "week" },
    measure: "workouts",
    actions: [
      { title: "A 30-minute workout, the first of three this week", minutes: 30 },
      { title: "A brisk 20-minute walk today", minutes: 20 },
      { title: "Put this week's three workout slots on your calendar", minutes: 10 },
    ],
    habit: { title: "Workout", days: [1, 3, 5], time: "07:00" },
    weeklyPriority: "Protect three workout slots, even short ones.",
    support: ["Find realistic workout times around your schedule", "Check in when a session slips and find another slot", "Show your consistency week over week"],
    why: "Three manageable sessions a week builds the routine first. Once it holds for a few weeks, it's easier to add intensity than to recover from burning out early.",
  },
  finances: {
    goal: { title: "Save $1,000", category: "money", goal_type: "one_time", target_value: 1000, target_unit: "dollars", period: null },
    measure: "dollars",
    actions: [
      { title: "Review last month's spending and find one thing to cut", minutes: 20 },
      { title: "Set up an automatic weekly transfer to savings", minutes: 15 },
      { title: "Cancel one subscription you don't use", minutes: 10 },
    ],
    habit: { title: "Weekly money check-in", days: [7], time: "18:00" },
    weeklyPriority: "Know where last month's money went.",
    support: ["Keep your savings target in view", "Run a short weekly money check-in with you", "Flag spending that pulls against your goal"],
    why: "Saving starts with knowing where money goes. A short review shows what you can redirect, and an automatic transfer makes saving the default instead of a decision.",
  },
  career: {
    goal: { title: "Spend five focused hours a week on my career", category: "career", goal_type: "recurring", target_value: 5, target_unit: "hours", period: "week" },
    measure: "hours",
    actions: [
      { title: "Block one focused hour for your career this week", minutes: 60 },
      { title: "Write down the one skill or step that would move you forward most", minutes: 15 },
      { title: "Reach out to one person who's a step ahead of you", minutes: 15 },
    ],
    habit: { title: "Career focus block", days: [2, 4], time: "19:00" },
    weeklyPriority: "Protect at least one focused career block.",
    support: ["Find focused time between your other commitments", "Turn the big goal into weekly steps", "Notice when work crowds it out and help you adjust"],
    why: "Career progress comes from steady, protected time more than bursts of motivation. Starting with one hour this week makes the five-hour target realistic.",
  },
  productivity: {
    goal: { title: "Plan each day before it starts", category: "personal", goal_type: "recurring", target_value: 5, target_unit: "days", period: "week" },
    measure: "days",
    actions: [
      { title: "Write tomorrow's three priorities tonight", minutes: 10 },
      { title: "Clear and sort your task list", minutes: 20 },
      { title: "Block your most important task on tomorrow's calendar", minutes: 10 },
    ],
    habit: { title: "Plan tomorrow", days: [1, 2, 3, 4, 7], time: "21:00" },
    weeklyPriority: "Decide each day's top three before it starts.",
    support: ["Draft a realistic plan for your day", "Spot when there's more on the list than time allows", "Move what doesn't fit instead of letting it pile up"],
    why: "A few minutes of planning the night before removes most of the morning's decisions. Three priorities is enough to focus without overcommitting.",
  },
  relationships: {
    goal: { title: "Make time for the people I care about", category: "relationships", goal_type: "recurring", target_value: 2, target_unit: "times", period: "week" },
    measure: "times",
    actions: [
      { title: "Call or message someone you've been meaning to", minutes: 15 },
      { title: "Plan one dinner or walk with someone this week", minutes: 10 },
      { title: "Send a thank-you message to someone who helped you", minutes: 5 },
    ],
    habit: { title: "Reach out to someone", days: [3, 7], time: "18:30" },
    weeklyPriority: "Make one plan with someone who matters to you.",
    support: ["Remind you before the week gets away", "Find time for people around your schedule", "Reflect on how the week felt, not just what got done"],
    why: "Relationships rarely suffer from a lack of caring, only a lack of time. Two small, deliberate moments a week keep people close without another big commitment.",
  },
  habits: {
    goal: { title: "Hold a 30-minute focus block every day", category: "personal", goal_type: "recurring", target_value: 30, target_unit: "minutes", period: "day" },
    measure: "minutes",
    actions: [
      { title: "One 30-minute focus block today, phone in another room", minutes: 30 },
      { title: "Set tomorrow's alarm and lay out what you need tonight", minutes: 10 },
      { title: "Pick the one habit you'll protect this week", minutes: 5 },
    ],
    habit: { title: "Focus block", days: [1, 2, 3, 4, 5], time: "09:00" },
    weeklyPriority: "Keep the focus block on weekdays.",
    support: ["Attach the habit to something you already do", "Check in when you miss a day, without judgment", "Show the streak building over time"],
    why: "Discipline is easier to build as one small habit you repeat than as a new set of rules. A daily block at the same time turns it into a routine.",
  },
  growth: {
    goal: { title: "Read for 20 minutes a day", category: "reading", goal_type: "recurring", target_value: 20, target_unit: "minutes", period: "day" },
    measure: "minutes",
    actions: [
      { title: "Read 10 pages tonight", minutes: 20 },
      { title: "Choose the book or course you'll start with", minutes: 10 },
      { title: "Journal for five minutes about where you want to grow", minutes: 5 },
    ],
    habit: { title: "Reading", days: [1, 2, 3, 4, 5, 6, 7], time: "21:30" },
    weeklyPriority: "Make room for 20 minutes of reading most days.",
    support: ["Fit growth into the time you really have", "Turn a vague intention into small steps", "Reflect with you on what you're learning"],
    why: "Growth comes from small, steady input. Twenty minutes a day adds up to more than a book a month without needing a big block of time.",
  },
  other: {
    goal: { title: "Make steady progress on what matters to me", category: "personal", goal_type: "recurring", target_value: 3, target_unit: "times", period: "week" },
    measure: "sessions",
    actions: [
      { title: "Take one 30-minute step toward it today", minutes: 30 },
      { title: "Write down what done looks like", minutes: 10 },
      { title: "Schedule three short sessions this week", minutes: 10 },
    ],
    habit: { title: "Progress session", days: [1, 3, 5], time: "18:00" },
    weeklyPriority: "Three short sessions toward your goal.",
    support: ["Break the goal into weekly steps", "Find time for it around your schedule", "Check in on progress and adjust with you"],
    why: "A clear, repeated session turns an intention into something you do. Three short sessions a week is enough to build momentum without overloading your week.",
  },
};

const KEYWORDS: [FocusKey, RegExp][] = [
  ["fitness", /\b(shape|fit|fitness|gym|work ?outs?|exercis\w*|run(ning)?|marathon|5k|10k|weight|lose|lift\w*|strength|health(y|ier)?|walk\w*|sleep|diet|eat\w*)\b/i],
  ["finances", /(\$\s?\d|\b(sav(e|ing|ings)|money|debt|budget\w*|spend\w*|invest\w*|financ\w*|emergency fund|pay off|income)\b)/i],
  ["career", /\b(career|job|promotion|business|study|studying|degree|exam|school|class|course|portfolio|resume|résumé|interview|skill)\b/i],
  ["productivity", /\b(organi[sz]\w*|productiv\w*|procrastinat\w*|plan(ning)?|schedule|time management|overwhelm\w*|focus(ed)?)\b/i],
  ["relationships", /\b(relationship\w*|friends?|family|partner|wife|husband|kids|children|parents?|social|dating|lonely)\b/i],
  ["habits", /\b(disciplin\w*|habits?|routine|consisten\w*|wake up|morning|phone|screen time|quit|stop)\b/i],
  ["growth", /\b(read\w*|learn\w*|grow\w*|journal\w*|meditat\w*|mindful\w*|confiden\w*|language|instrument|guitar|piano)\b/i],
];

/** The focus areas a goal written in someone's own words touches, in the order they're mentioned. */
export function detectFocus(text: string): FocusKey[] {
  const found: { key: FocusKey; at: number }[] = [];
  for (const [key, re] of KEYWORDS) {
    const m = re.exec(text);
    if (m) found.push({ key, at: m.index });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.key);
}

/** "$2,500" or "2500 dollars" in the text, if any. */
export function parseAmount(text: string): number | null {
  const m = /\$\s?(\d[\d,]*(?:\.\d+)?)\s?(k)?|(\d[\d,]*)\s?(k)?\s?(?:dollars|usd)\b/i.exec(text);
  if (!m) return null;
  const n = Number((m[1] ?? m[3]).replace(/,/g, "")) * (m[2] || m[4] ? 1000 : 1);
  return Number.isFinite(n) && n > 0 && n <= 1_000_000 ? Math.round(n) : null;
}

function cap(s: string): string {
  const t = s.trim().replace(/\s+/g, " ").replace(/[.!]+$/, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "I want to run a half marathon" → "Run a half marathon". */
export function goalFromWords(text: string): string {
  const first = text.split(/[.;\n]|,\s*(?:and\s+)?|\band\b/i).map((s) => s.trim()).find((s) => s.length > 2) ?? text;
  const stripped = first.replace(/^(i\s+(really\s+)?(want|would like|'d like|need|hope|plan)\s+to\s+|i\s+wanna\s+|to\s+)/i, "");
  return cap(stripped).slice(0, 120);
}

function weeksIn(timeline: TimelineKey): number {
  const d = timelineDays(timeline);
  return d ? Math.max(4, Math.round(d / 7)) : 12;
}

function plural(n: number, unit: string): string {
  return `${n} ${n === 1 ? unit.replace(/s$/, "") : unit}`;
}

/** Up to three measurable milestones for a goal over a timeline. */
export function milestonesFor(goal: PlanGoal, measure: string, timeline: TimelineKey): string[] {
  const weeks = weeksIn(timeline);
  const halfway = Math.max(2, Math.round(weeks / 2));
  const end = timeline === "none" ? "after 12 weeks" : "by your deadline";
  if (goal.goal_type === "one_time") {
    if (goal.target_value && goal.target_unit === "dollars") {
      const v = goal.target_value;
      const fmt = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
      return [`First ${fmt(v * 0.1)} set aside in your first two weeks`, `${fmt(v / 2)} saved by the halfway point`, `${fmt(v)} saved ${end}`];
    }
    return ["Define what done looks like and the first three steps", "Halfway: the hardest part started", `Finished ${end}`];
  }
  const target = goal.target_value ?? 1;
  const per = goal.period ?? "week";
  const perWeek = per === "day" ? target * 7 : per === "month" ? target / 4 : target;
  const rate = `${plural(target, measure)} a ${per}`;
  const total = Math.round(perWeek * weeks);
  return [
    `${cap(rate)} for your first two weeks`,
    `${halfway} weeks in a row at ${rate}`,
    measure === "minutes" || measure === "hours" ? `${plural(Math.round(total), measure)} in total ${end}` : `${plural(total, measure)} completed ${end}`,
  ];
}

/** The plan without AI: from the template for the main focus. */
export function rulePlan(req: PlanRequest): FirstPlan {
  const text = req.text.trim();
  const fromText = detectFocus(text);
  const chosen = req.focus.filter((f) => f !== "other");
  // Prefer an area the person both wrote about and picked: "I work nights and want to run a 5k"
  // with Fitness picked is about fitness, not career.
  const focus: FocusKey = fromText.find((f) => (chosen as string[]).includes(f)) ?? fromText[0] ?? chosen[0] ?? (text ? "other" : "growth");
  const t = TEMPLATES[focus];

  let goal: PlanGoal = { ...t.goal };
  const amount = focus === "finances" ? parseAmount(text) : null;
  if (amount) goal = { ...goal, title: `Save $${amount.toLocaleString("en-US")}`, target_value: amount };
  if (focus === "other" && text) goal = { ...goal, title: goalFromWords(text) };

  const avoid = new Set((req.avoid ?? []).map((a) => a.trim().toLowerCase()));
  const action = t.actions.find((a) => !avoid.has(a.title.toLowerCase())) ?? t.actions[(req.avoid?.length ?? 0) % t.actions.length];

  const also = [...new Set([...fromText.slice(1), ...chosen])].filter((f) => f !== focus && f !== "other").slice(0, 2);

  return {
    focus,
    goal,
    milestones: milestonesFor(goal, t.measure, req.timeline),
    firstAction: action,
    habit: t.habit,
    weeklyPriority: t.weeklyPriority,
    support: t.support,
    why: t.why,
    alsoGoals: also.map((f) => TEMPLATES[f].goal),
    source: "rules",
  };
}

/** Another first action for the same plan (rules), skipping ones already shown. */
export function nextRuleAction(focus: FocusKey, avoid: string[]): FirstPlan["firstAction"] {
  const t = TEMPLATES[focus];
  const seen = new Set(avoid.map((a) => a.trim().toLowerCase()));
  return t.actions.find((a) => !seen.has(a.title.toLowerCase())) ?? t.actions[avoid.length % t.actions.length];
}

/** JSON schema the model fills (strict mode: every field required, nulls allowed where noted). */
export const FIRST_PLAN_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["focus", "goal", "milestones", "first_action", "habit", "weekly_priority", "support", "why", "also_goals"],
  properties: {
    focus: { type: "string", enum: FOCUS_KEYS },
    goal: { $ref: "#/$defs/goal" },
    milestones: { type: "array", items: { type: "string" } },
    first_action: {
      type: "object",
      additionalProperties: false,
      required: ["title", "minutes"],
      properties: { title: { type: "string" }, minutes: { type: ["integer", "null"] } },
    },
    habit: {
      type: "object",
      additionalProperties: false,
      required: ["title", "days", "time"],
      properties: { title: { type: "string" }, days: { type: "array", items: { type: "integer" } }, time: { type: "string" } },
    },
    weekly_priority: { type: "string" },
    support: { type: "array", items: { type: "string" } },
    why: { type: "string" },
    also_goals: { type: "array", items: { $ref: "#/$defs/goal" } },
  },
  $defs: {
    goal: {
      type: "object",
      additionalProperties: false,
      required: ["title", "category", "goal_type", "target_value", "target_unit", "period"],
      properties: {
        title: { type: "string" },
        category: { type: "string", enum: ["fitness", "health", "school", "career", "business", "money", "reading", "relationships", "personal", "other"] },
        goal_type: { type: "string", enum: ["recurring", "one_time"] },
        target_value: { type: ["number", "null"] },
        target_unit: { type: ["string", "null"] },
        period: { type: ["string", "null"], enum: ["day", "week", "month", null] },
      },
    },
  },
} as const;

export interface ModelPlan {
  focus: FocusKey;
  goal: PlanGoal;
  milestones: string[];
  first_action: { title: string; minutes: number | null };
  habit: { title: string; days: number[]; time: string };
  weekly_priority: string;
  support: string[];
  why: string;
  also_goals: PlanGoal[];
}

/** Validates and tidies the model's plan; null when it doesn't hold up (the rules take over). */
export function fromModelPlan(m: ModelPlan | null): FirstPlan | null {
  if (!m) return null;
  const goalFix = (g: PlanGoal): PlanGoal =>
    g.goal_type === "recurring" ? { ...g, period: g.period ?? "week", target_value: g.target_value ?? 3, target_unit: g.target_unit ?? "times" } : { ...g, period: null };
  const parsed = firstPlanSchema.safeParse({
    focus: m.focus,
    goal: goalFix(m.goal),
    milestones: m.milestones.slice(0, 3),
    firstAction: { title: m.first_action.title, minutes: m.first_action.minutes == null ? null : Math.min(240, Math.max(5, Math.round(m.first_action.minutes))) },
    habit: { title: m.habit.title, days: [...new Set(m.habit.days)].filter((d) => d >= 1 && d <= 7).sort(), time: m.habit.time },
    weeklyPriority: m.weekly_priority,
    support: m.support.slice(0, 3),
    why: m.why,
    alsoGoals: m.also_goals.slice(0, 2).map(goalFix),
    source: "ai",
  });
  return parsed.success ? parsed.data : null;
}

export function firstPlanPrompt(req: PlanRequest, today: string): string {
  const focus = req.focus.map((f) => FOCUS_OPTIONS.find((o) => o.key === f)?.label).filter(Boolean).join(", ") || "not chosen";
  const timeline = TIMELINE_OPTIONS.find((t) => t.key === req.timeline)?.label ?? "No specific deadline";
  return [
    `Today is ${today}. A new user is setting up Arovenna, their AI accountability partner.`,
    `Areas they chose: ${focus}.`,
    `In their words, they want to accomplish: """${req.text.slice(0, 600)}"""`,
    `Timeline: ${timeline}.`,
    req.avoid?.length ? `They asked for a different first action than: ${req.avoid.map((a) => `"${a}"`).join(", ")}.` : "",
    "",
    "Draft their starting plan:",
    "- goal: the single most important goal in their words, made measurable (a recurring target like 3 workouts/week, or a one-time target like $1,000). Title under 60 characters, written as they'd say it, no emoji.",
    "- milestones: three short measurable checkpoints across the timeline.",
    "- first_action: one realistic, small action they can do this week (under 60 minutes for most goals). Not a big leap.",
    "- habit: one routine that supports the goal, with ISO weekdays (1=Mon…7=Sun) and a sensible 24h time (HH:MM).",
    "- weekly_priority: one sentence on what matters most this week.",
    "- support: three short ways you'll help (planning around their schedule, check-ins, adjusting when life gets in the way). No promises about integrations.",
    "- why: two or three calm sentences explaining why this plan fits what they said. Encouraging without hype.",
    "- also_goals: other distinct goals they mentioned (max 2), made measurable the same way; empty if none.",
    "Never invent facts about them beyond what they wrote.",
  ]
    .filter(Boolean)
    .join("\n");
}
