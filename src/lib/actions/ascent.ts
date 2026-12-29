"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { completeJSON } from "@/lib/ai/chat";
import { getAI } from "@/lib/ai/client";
import { aiGate } from "@/lib/billing/gate";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, localDate } from "@/lib/time";
import { goalSchema } from "@/lib/validation/schemas";
import {
  FIRST_PLAN_JSON_SCHEMA,
  FOCUS_KEYS,
  FOCUS_OPTIONS,
  TIMELINE_KEYS,
  TIMELINE_OPTIONS,
  firstPlanPrompt,
  fromModelPlan,
  nextRuleAction,
  planGoalSchema,
  rulePlan,
  timelineDays,
  type FirstPlan,
  type ModelPlan,
} from "@/lib/onboarding/first-plan";
import { GENERIC_ERROR, NOT_SIGNED_IN, type ActionResult } from "./result";

/*
 * The Ascent (first-run onboarding). Two server steps:
 * - draftFirstPlan: the advisor turns the person's focus and goal, in their
 *   own words, into a measurable starting plan (AI when configured, rules
 *   otherwise). Nothing is saved.
 * - beginAscent: saves only what they accepted, as ordinary rows the rest of
 *   the app already understands: goals, today's first action (a priority task
 *   linked to the goal), the routine as a reminder, and what they told us as
 *   advisor memories.
 */

/** AI drafts per person per hour; past this the rules draft the plan. */
const AI_DRAFTS_PER_HOUR = 8;

const requestSchema = z.object({
  focus: z.array(z.enum(FOCUS_KEYS)).max(FOCUS_KEYS.length),
  text: z.string().trim().max(600),
  timeline: z.enum(TIMELINE_KEYS),
  avoid: z.array(z.string().max(200)).max(6).optional(),
});

export type DraftRequest = z.infer<typeof requestSchema>;

async function underAIBudget(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return true;
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from("ai_usage_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("feature", "onboarding").gte("created_at", since);
  return (count ?? 0) < AI_DRAFTS_PER_HOUR;
}

export async function draftFirstPlan(input: DraftRequest): Promise<{ ok: true; plan: FirstPlan } | { ok: false; error: string }> {
  const session = await getSessionUser();
  if (!session) return { ok: false, error: NOT_SIGNED_IN.error ?? "Please sign in again." };
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const req = parsed.data;

  if (getAI() && (req.text || req.focus.length) && (await underAIBudget(session.userId)) && (await aiGate(session.supabase, session.userId, "onboarding", { kind: session.isDemo ? "demo" : session.isGuest ? "guest" : "user" })).ok) {
    const { data: profile } = await session.supabase.from("profiles").select("timezone").eq("id", session.userId).single();
    const today = localDate(profile?.timezone || "UTC");
    const model = await completeJSON<ModelPlan>(
      [
        { role: "system", content: "You are Arovenna, a calm, intelligent personal accountability partner. You turn intentions into realistic, measurable plans. Respond only with the requested JSON." },
        { role: "user", content: firstPlanPrompt(req, today) },
      ],
      "first_plan",
      FIRST_PLAN_JSON_SCHEMA as unknown as Record<string, unknown>,
      { userId: session.userId, feature: "onboarding" },
      1200,
    );
    const plan = fromModelPlan(model);
    if (plan) return { ok: true, plan };
  }
  return { ok: true, plan: rulePlan(req) };
}

/** "Suggest another" for the first action: rules when the plan came from rules, otherwise a fresh draft. */
export async function anotherFirstAction(input: DraftRequest & { planFocus: (typeof FOCUS_KEYS)[number]; source: "ai" | "rules" }) {
  if (input.source === "rules") {
    const session = await getSessionUser();
    if (!session) return { ok: false as const, error: "Please sign in again." };
    return { ok: true as const, action: nextRuleAction(input.planFocus, input.avoid ?? []) };
  }
  const res = await draftFirstPlan(input);
  return res.ok ? { ok: true as const, action: res.plan.firstAction } : res;
}

const timeHHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const beginSchema = z.object({
  goal: planGoalSchema,
  alsoGoals: z.array(planGoalSchema).max(2),
  timeline: z.enum(TIMELINE_KEYS),
  firstAction: z.string().trim().min(1, "Choose or write your first action.").max(200),
  /** When they'll do it today (an implementation intention); null for "any time". */
  firstActionTime: timeHHMM.nullable().optional(),
  firstActionMinutes: z.number().int().min(5).max(240).nullable().optional(),
  habit: z.object({ title: z.string().trim().min(1).max(120), days: z.array(z.number().int().min(1).max(7)).min(1).max(7), time: timeHHMM }).nullable(),
  focus: z.array(z.enum(FOCUS_KEYS)).max(FOCUS_KEYS.length),
  intention: z.string().trim().max(600),
  weeklyPriority: z.string().trim().max(200),
});

export type BeginInput = z.infer<typeof beginSchema>;

export async function beginAscent(input: BeginInput): Promise<ActionResult & { goalId?: string; taskId?: string }> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  const parsed = beginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, userId } = session;
  const p = parsed.data;

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).single();
  const today = localDate(profile?.timezone || "UTC");
  const days = timelineDays(p.timeline);
  const until = days ? addDays(today, days) : null;
  const span = TIMELINE_OPTIONS.find((t) => t.key === p.timeline)?.label.toLowerCase() ?? "";

  const toRow = (g: z.infer<typeof planGoalSchema>, priority: "high" | "medium") =>
    goalSchema.safeParse({
      ...g,
      description: g.goal_type === "recurring" && until ? `Building this ${span}, until ${until}.` : null,
      due_date: until,
      priority,
    });
  const main = toRow(p.goal, "high");
  if (!main.success) return { ok: false, error: main.error.issues[0].message };
  const extras = p.alsoGoals.map((g) => toRow(g, "medium")).flatMap((r) => (r.success ? [r.data] : []));

  const { data: last } = await supabase.from("goals").select("rank").eq("user_id", userId).order("rank", { ascending: false }).limit(1).maybeSingle();
  const base = (last?.rank ?? -1) + 1;
  const { data: created, error } = await supabase
    .from("goals")
    .insert([main.data, ...extras].map((g, i) => ({ ...g, user_id: userId, rank: base + i })))
    .select("id, rank");
  const goalId = created?.find((g) => g.rank === base)?.id;
  if (error || !goalId) return GENERIC_ERROR;

  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .insert({
      user_id: userId,
      goal_id: goalId,
      title: p.firstAction,
      task_date: today,
      is_priority: true,
      scheduled_start: p.firstActionTime ?? null,
      duration_minutes: p.firstActionTime ? (p.firstActionMinutes ?? 30) : (p.firstActionMinutes ?? null),
    })
    .select("id")
    .single();

  if (p.habit) {
    await supabase.from("reminders").insert({ user_id: userId, title: p.habit.title, remind_at: p.habit.time, days_of_week: [...new Set(p.habit.days)].sort(), goal_id: goalId });
  }

  // What they told the advisor, so its first answers aren't generic. Plain notes they can see and delete.
  const focusLabels = p.focus.map((f) => FOCUS_OPTIONS.find((o) => o.key === f)?.label).filter(Boolean);
  const memories = [
    p.intention ? { kind: "fact", content: `In their own words, they want to: ${p.intention}`.slice(0, 500) } : null,
    focusLabels.length ? { kind: "preference", content: `Focus areas they chose when starting: ${focusLabels.join(", ")}.` } : null,
    p.weeklyPriority ? { kind: "note", content: `Priority for their first week: ${p.weeklyPriority}`.slice(0, 500) } : null,
  ].filter((m): m is { kind: string; content: string } => m !== null);
  if (memories.length) await supabase.from("user_memories").insert(memories.map((m) => ({ ...m, user_id: userId, source: "user" })));

  revalidatePath("/", "layout");
  if (taskError || !task) return { ok: true, goalId, error: "Your goal is saved, but the first action couldn't be added. You can add it on Today." };
  return { ok: true, goalId, taskId: task.id };
}
