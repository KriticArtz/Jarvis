"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { addDays, localDate } from "@/lib/time";
import { goalSchema } from "@/lib/validation/schemas";
import { GENERIC_ERROR, NOT_SIGNED_IN, type ActionResult } from "./result";

/**
 * The Ascent (first-run onboarding): one server step that saves the user's
 * first goal and their first move (a priority task for today, linked to the
 * goal). Both are ordinary rows the rest of the app already understands.
 */
const ascentSchema = z.object({
  goal: z.object({
    title: z.string(),
    category: z.string(),
    goal_type: z.enum(["recurring", "one_time"]),
    target_value: z.number().nullable(),
    target_unit: z.string().nullable(),
    period: z.enum(["day", "week", "month"]).nullable(),
  }),
  timelineDays: z.union([z.literal(30), z.literal(90), z.literal(365)]),
  firstStep: z.string().trim().min(1, "Choose or write your first move.").max(200),
});

export type AscentInput = z.infer<typeof ascentSchema>;

export async function beginAscent(input: AscentInput): Promise<ActionResult & { goalId?: string; taskId?: string }> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  const parsed = ascentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { supabase, userId } = session;

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).single();
  const today = localDate(profile?.timezone || "UTC");
  const until = addDays(today, parsed.data.timelineDays);
  const g = parsed.data.goal;
  const goal = goalSchema.safeParse({
    title: g.title,
    description: g.goal_type === "recurring" ? `Building this over ${parsed.data.timelineDays === 365 ? "a year" : `${parsed.data.timelineDays} days`}, until ${until}.` : null,
    category: g.category,
    goal_type: g.goal_type,
    target_value: g.target_value,
    target_unit: g.target_unit,
    period: g.period,
    due_date: until,
    priority: "high",
  });
  if (!goal.success) return { ok: false, error: goal.error.issues[0].message };

  const { data: last } = await supabase.from("goals").select("rank").eq("user_id", userId).order("rank", { ascending: false }).limit(1).maybeSingle();
  const { data: created, error } = await supabase
    .from("goals")
    .insert({ ...goal.data, user_id: userId, rank: (last?.rank ?? -1) + 1 })
    .select("id")
    .single();
  if (error || !created) return GENERIC_ERROR;

  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .insert({ user_id: userId, goal_id: created.id, title: parsed.data.firstStep, task_date: today, is_priority: true })
    .select("id")
    .single();
  if (taskError || !task) return { ok: true, goalId: created.id, error: "Your goal is saved, but the first move couldn't be added. You can add it on Today." };

  revalidatePath("/", "layout");
  return { ok: true, goalId: created.id, taskId: task.id };
}
