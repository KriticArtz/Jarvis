"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { localDate } from "@/lib/time";
import { fieldErrors, uuid } from "@/lib/validation/schemas";
import { GENERIC_ERROR, NOT_SIGNED_IN, type ActionResult } from "./result";

const milestoneSchema = z.object({
  kind: z.enum(["goal", "stage", "personal"]).default("personal"),
  title: z.string().trim().min(1, "Give the milestone a name.").max(140, "Keep the name under 140 characters."),
  note: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().trim().max(1000).optional()),
  goal_id: z.preprocess((v) => (v === "" || v == null ? undefined : v), uuid.optional()),
  achieved_on: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
});

/**
 * Keep a milestone: a personal one the user writes, or one Arovenna derived
 * from their progress (a goal milestone or a mountain stage). Saving the same
 * derived milestone twice is a no-op.
 */
export async function saveMilestone(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  const parsed = milestoneSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error), error: parsed.error.issues[0].message };
  const { supabase, userId } = session;
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).single();
  const today = localDate(profile?.timezone || "UTC");
  const achieved = parsed.data.achieved_on ?? today;
  if (achieved > today) return { ok: false, error: "A milestone is something you've already reached." };
  const { error } = await supabase.from("saved_milestones").insert({
    user_id: userId,
    kind: parsed.data.kind,
    title: parsed.data.title,
    note: parsed.data.note ?? null,
    goal_id: parsed.data.goal_id ?? null,
    achieved_on: achieved,
  });
  // 23505: this derived milestone is already saved.
  if (error && error.code !== "23505") return GENERIC_ERROR;
  revalidatePath("/progress", "layout");
  return { ok: true, message: "Milestone saved." };
}

export async function deleteMilestone(id: string): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  if (!uuid.safeParse(id).success) return GENERIC_ERROR;
  const { error } = await session.supabase.from("saved_milestones").delete().eq("id", id).eq("user_id", session.userId);
  if (error) return GENERIC_ERROR;
  revalidatePath("/progress", "layout");
  return { ok: true };
}
