"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { addDays, localDate } from "@/lib/time";
import { entryRow, healthEntrySchema } from "@/lib/health/entries";
import { fieldErrors, uuid } from "@/lib/validation/schemas";
import { GENERIC_ERROR, NOT_SIGNED_IN, type ActionResult } from "./result";

/** Save one hand-logged health entry (sleep, activity or recovery) for today or an earlier day. */
export async function saveHealthEntry(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  const parsed = healthEntrySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error), error: parsed.error.issues[0].message };
  const { supabase, userId } = session;
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).single();
  const today = localDate(profile?.timezone || "UTC");
  if (parsed.data.date > today) return { ok: false, error: "You can't log a day that hasn't happened yet." };
  if (parsed.data.date < addDays(today, -366)) return { ok: false, error: "Choose a day within the last year." };
  const { error } = await supabase.from("health_entries").insert({ ...entryRow(parsed.data), user_id: userId });
  if (error) return GENERIC_ERROR;
  revalidatePath("/health");
  revalidatePath("/progress");
  return { ok: true, message: "Saved." };
}

export async function deleteHealthEntry(id: string): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  if (!uuid.safeParse(id).success) return GENERIC_ERROR;
  const { error } = await session.supabase.from("health_entries").delete().eq("id", id).eq("user_id", session.userId);
  if (error) return GENERIC_ERROR;
  revalidatePath("/health");
  return { ok: true };
}
