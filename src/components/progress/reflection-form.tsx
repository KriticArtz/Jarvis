"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/actions/result";
import { savePeriodReflection } from "@/lib/actions/period-review";
import { Field, FormMessage, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useToast } from "@/components/ui/toast";

/** The user's own words on a month or year: what went well, what to change, what's next. */
export function ReflectionForm({
  period,
  start,
  label,
  initial,
}: {
  period: "month" | "year";
  start: string;
  label: string;
  initial: { went_well: string | null; to_change: string | null; focus_next: string | null } | null;
}) {
  const toast = useToast();
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await savePeriodReflection(prev, fd);
    if (res.ok) toast({ title: "Reflection saved", tone: "success" });
    return res;
  }, { ok: false });
  const err = state.fieldErrors ?? {};
  const next = period === "month" ? "next month" : "next year";
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="period" value={period} />
      <input type="hidden" name="start" value={start} />
      <Field label={`What went well in ${label}?`} htmlFor="r-well" error={err.went_well}>
        <Textarea id="r-well" name="went_well" rows={3} maxLength={2000} defaultValue={initial?.went_well ?? ""} />
      </Field>
      <Field label="What would you change?" htmlFor="r-change" error={err.to_change}>
        <Textarea id="r-change" name="to_change" rows={3} maxLength={2000} defaultValue={initial?.to_change ?? ""} />
      </Field>
      <Field label={`Your focus for ${next}`} htmlFor="r-next" error={err.focus_next}>
        <Textarea id="r-next" name="focus_next" rows={2} maxLength={2000} defaultValue={initial?.focus_next ?? ""} />
      </Field>
      {state.error && !state.ok ? <FormMessage>{state.error}</FormMessage> : null}
      <div>
        <SubmitButton pendingText="Saving…">Save reflection</SubmitButton>
      </div>
    </form>
  );
}
