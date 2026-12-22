"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { reminderSchema } from "@/lib/reminders";
import { fieldErrors, uuid } from "@/lib/validation/schemas";
import { GENERIC_ERROR, NOT_SIGNED_IN, type ActionResult } from "./result";

const MAX_REMINDERS = 30;

export async function createReminder(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  const parsed = reminderSchema.safeParse({
    title: formData.get("title"),
    remind_at: formData.get("remind_at"),
    days_of_week: formData.getAll("days_of_week"),
    goal_id: formData.get("goal_id"),
  });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error), error: parsed.error.issues[0].message };
  const { supabase, userId } = session;
  const { count } = await supabase.from("reminders").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if ((count ?? 0) >= MAX_REMINDERS) return { ok: false, error: `You can keep up to ${MAX_REMINDERS} reminders.` };
  const { error } = await supabase.from("reminders").insert({ ...parsed.data, goal_id: parsed.data.goal_id ?? null, user_id: userId });
  if (error) return GENERIC_ERROR;
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return { ok: true, message: "Reminder added." };
}

export async function setReminderEnabled(id: string, enabled: boolean): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  if (!uuid.safeParse(id).success) return GENERIC_ERROR;
  const { error } = await session.supabase.from("reminders").update({ enabled }).eq("id", id).eq("user_id", session.userId);
  if (error) return GENERIC_ERROR;
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteReminder(id: string): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  if (!uuid.safeParse(id).success) return GENERIC_ERROR;
  const { error } = await session.supabase.from("reminders").delete().eq("id", id).eq("user_id", session.userId);
  if (error) return GENERIC_ERROR;
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return { ok: true };
}
