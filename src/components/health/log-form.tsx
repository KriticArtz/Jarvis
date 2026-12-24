"use client";

import { useActionState, useState } from "react";
import { Activity, Bed, HeartPulse } from "lucide-react";
import type { ActionResult } from "@/lib/actions/result";
import { saveHealthEntry } from "@/lib/actions/health";
import { ACTIVITY_LABEL, ACTIVITY_TYPES, type HealthEntryKind } from "@/lib/health/entries";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SubmitButton } from "@/components/ui/submit-button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

const KINDS = [
  { value: "sleep" as const, label: "Sleep", icon: <Bed className="size-4" aria-hidden /> },
  { value: "activity" as const, label: "Activity", icon: <Activity className="size-4" aria-hidden /> },
  { value: "recovery" as const, label: "Recovery", icon: <HeartPulse className="size-4" aria-hidden /> },
];

/**
 * Log health information by hand: sleep, an activity, or how recovered you
 * feel. Works with or without a connected device; entries are labelled
 * "Logged by you" everywhere they appear.
 */
export function HealthLogForm({ today, minDate, initialKind = "sleep" }: { today: string; minDate: string; initialKind?: HealthEntryKind }) {
  const [kind, setKind] = useState<HealthEntryKind>(initialKind);
  const [formKey, setFormKey] = useState(0);
  const toast = useToast();
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, formData) => {
    const res = await saveHealthEntry(prev, formData);
    if (res.ok) {
      toast({ title: `${KINDS.find((k) => k.value === formData.get("kind"))?.label ?? "Entry"} logged`, tone: "success" });
      setFormKey((k) => k + 1);
    }
    return res;
  }, { ok: false });
  const err = state.fieldErrors ?? {};

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl options={KINDS} value={kind} onChange={setKind} aria-label="What to log" />
      <form key={`${kind}-${formKey}`} action={action} className="flex animate-fade-in flex-col gap-4" noValidate>
        <input type="hidden" name="kind" value={kind} />
        <Field label="Day" htmlFor="h-date" error={err.date} className="max-w-[220px]">
          <Input id="h-date" name="date" type="date" defaultValue={today} min={minDate} max={today} required />
        </Field>

        {kind === "sleep" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Hours slept" htmlFor="h-sleep" error={err.sleepHours} hint="For example 7.5">
              <Input id="h-sleep" name="sleepHours" type="number" inputMode="decimal" step="0.25" min="0" max="24" required />
            </Field>
            <Scale name="sleepQuality" label="How well did you sleep?" low="Poorly" high="Very well" error={err.sleepQuality} />
          </div>
        ) : null}

        {kind === "activity" ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Activity" htmlFor="h-type" error={err.activityType}>
              <Select id="h-type" name="activityType" defaultValue="walk">
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ACTIVITY_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Minutes" htmlFor="h-min" error={err.activeMinutes}>
              <Input id="h-min" name="activeMinutes" type="number" inputMode="numeric" min="0" max="1440" />
            </Field>
            <Field label="Steps" htmlFor="h-steps" error={err.steps} hint="Optional">
              <Input id="h-steps" name="steps" type="number" inputMode="numeric" min="0" max="200000" />
            </Field>
          </div>
        ) : null}

        {kind === "recovery" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Scale name="energy" label="Energy" low="Drained" high="Full" error={err.energy} />
            <Scale name="stress" label="Stress" low="Calm" high="Very stressed" error={err.stress} />
            <Scale name="soreness" label="Soreness" low="None" high="Very sore" error={err.soreness} />
            <Field label="Resting heart rate" htmlFor="h-hr" error={err.restingHeartRate} hint="Optional, beats per minute">
              <Input id="h-hr" name="restingHeartRate" type="number" inputMode="numeric" min="25" max="220" />
            </Field>
          </div>
        ) : null}

        <Field label="Note" htmlFor="h-note" error={err.note} hint="Optional">
          <Textarea id="h-note" name="note" rows={2} maxLength={500} />
        </Field>
        {state.error && !state.ok ? <FormMessage>{state.error}</FormMessage> : null}
        <div>
          <SubmitButton pendingText="Saving…">Save entry</SubmitButton>
        </div>
      </form>
    </div>
  );
}

/** A 1–5 rating as a row of radio pills. Leaving it unset is allowed. */
function Scale({ name, label, low, high, error }: { name: string; label: string; low: string; high: string; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-1.5" aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-1.5 text-[14px] font-medium">{label}</legend>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="relative flex-1">
            <input type="radio" name={name} value={n} className="peer sr-only" />
            <span
              className={cn(
                "flex h-10 cursor-pointer items-center justify-center rounded-control bg-surface-2 text-[14px] font-medium text-muted transition-colors",
                "peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-4 peer-focus-visible:ring-ring hover:text-foreground",
              )}
            >
              {n}
            </span>
          </label>
        ))}
      </div>
      <div className="flex justify-between text-[11.5px] text-subtle">
        <span>{low}</span>
        <span>{high}</span>
      </div>
      {error ? (
        <p id={`${name}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
