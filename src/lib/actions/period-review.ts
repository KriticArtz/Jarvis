"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { localDate } from "@/lib/time";
import { periodBounds } from "@/lib/progress/period-review";
import { fieldErrors } from "@/lib/validation/schemas";
import { GENERIC_ERROR, NOT_SIGNED_IN, type ActionResult } from "./result";

const text = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(2000, "Keep each answer under 2,000 characters.").nullable());
const reflectionSchema = z.object({
  period: z.enum(["month", "year"]),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  went_well: text,
  to_change: text,
  focus_next: text,
});

/** Save (or update) the user's reflection on a month or year. */
export async function savePeriodReflection(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  const parsed = reflectionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error), error: parsed.error.issues[0].message };
  const { supabase, userId } = session;
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", userId).single();
  const today = localDate(profile?.timezone || "UTC");
  const bounds = periodBounds(parsed.data.period, parsed.data.start, today);
  if (bounds.start > today) return { ok: false, error: "That period hasn't started yet." };
  const { error } = await supabase.from("period_reviews").upsert(
    {
      user_id: userId,
      period: parsed.data.period,
      period_start: bounds.start,
      went_well: parsed.data.went_well,
      to_change: parsed.data.to_change,
      focus_next: parsed.data.focus_next,
    },
    { onConflict: "user_id,period,period_start" },
  );
  if (error) return GENERIC_ERROR;
  revalidatePath("/progress/reviews");
  return { ok: true, message: "Reflection saved." };
}
