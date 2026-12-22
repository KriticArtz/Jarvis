"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { BellRing, Plus, Trash2 } from "lucide-react";
import type { ActionResult } from "@/lib/actions/result";
import { createReminder, deleteReminder, setReminderEnabled } from "@/lib/actions/reminders";
import { describeDays, type Reminder } from "@/lib/reminders";
import { formatTime12 } from "@/lib/time";
import { Field, FormMessage, Input, Select } from "@/components/ui/field";
import { Button, IconButton } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Op = { type: "toggle"; id: string; enabled: boolean } | { type: "delete"; id: string };

/** The user's reminders: on/off, remove, and a short form to add one. */
export function RemindersManager({ reminders, goals }: { reminders: Reminder[]; goals: { id: string; title: string }[] }) {
  const toast = useToast();
  const [, start] = useTransition();
  const [list, apply] = useOptimistic(reminders, (cur, op: Op) =>
    op.type === "delete" ? cur.filter((r) => r.id !== op.id) : cur.map((r) => (r.id === op.id ? { ...r, enabled: op.enabled } : r)),
  );
  const goalTitle = new Map(goals.map((g) => [g.id, g.title]));

  return (
    <div className="flex flex-col gap-4">
      {list.length ? (
        <ul className="divide-y divide-hairline">
          {list.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-3">
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", r.enabled ? "bg-gold-soft text-gold-ink" : "bg-surface-2 text-subtle")}>
                <BellRing className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("truncate text-[14.5px] font-medium", !r.enabled && "text-muted")}>{r.title}</p>
                <p className="type-num truncate text-[12.5px] text-muted">
                  {formatTime12(r.remindAt)} · {describeDays(r.daysOfWeek)}
                  {r.goalId && goalTitle.get(r.goalId) ? ` · ${goalTitle.get(r.goalId)}` : ""}
                </p>
              </div>
              <Switch
                checked={r.enabled}
                aria-label={`${r.title} ${r.enabled ? "on" : "off"}`}
                onCheckedChange={(enabled) =>
                  start(async () => {
                    apply({ type: "toggle", id: r.id, enabled });
                    const res = await setReminderEnabled(r.id, enabled);
                    if (!res.ok) toast({ title: "Couldn't update that reminder", tone: "danger" });
                  })
                }
              />
              <IconButton
                aria-label={`Delete ${r.title}`}
                onClick={() =>
                  start(async () => {
                    apply({ type: "delete", id: r.id });
                    const res = await deleteReminder(r.id);
                    if (!res.ok) toast({ title: "Couldn't delete that reminder", tone: "danger" });
                  })
                }
              >
                <Trash2 className="size-4" aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-muted">No reminders yet. Add one for a habit, a medication, or a moment to stop and stretch.</p>
      )}
      <NewReminder goals={goals} />
    </div>
  );
}

function NewReminder({ goals }: { goals: { id: string; title: string }[] }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  const toast = useToast();
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await createReminder(prev, fd);
    if (res.ok) {
      toast({ title: "Reminder added", tone: "success" });
      setKey((k) => k + 1);
      setOpen(false);
    }
    return res;
  }, { ok: false });
  if (!open) {
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <Plus className="size-4" aria-hidden /> Add a reminder
        </Button>
      </div>
    );
  }
  const err = state.fieldErrors ?? {};
  return (
    <form key={key} action={action} className="flex animate-fade-in flex-col gap-4 rounded-tile bg-surface-2/60 p-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
        <Field label="Remind me to" htmlFor="rm-title" error={err.title}>
          <Input id="rm-title" name="title" maxLength={120} placeholder="e.g. Take a walk" autoFocus />
        </Field>
        <Field label="At" htmlFor="rm-time" error={err.remind_at}>
          <Input id="rm-time" name="remind_at" type="time" defaultValue="08:00" />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-[14px] font-medium">On</legend>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((d, i) => (
            <label key={d} className="relative">
              <input type="checkbox" name="days_of_week" value={i + 1} defaultChecked className="peer sr-only" />
              <span className="flex h-9 min-w-12 cursor-pointer items-center justify-center rounded-full bg-surface px-3 text-[13px] font-medium text-muted transition-colors peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-4 peer-focus-visible:ring-ring">
                {d}
              </span>
            </label>
          ))}
        </div>
        {err.days_of_week ? <p className="mt-1.5 text-sm text-danger">{err.days_of_week}</p> : null}
      </fieldset>
      {goals.length ? (
        <Field label="For a goal" htmlFor="rm-goal" hint="Optional">
          <Select id="rm-goal" name="goal_id" defaultValue="">
            <option value="">None</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {state.error && !state.ok ? <FormMessage>{state.error}</FormMessage> : null}
      <div className="flex gap-2">
        <SubmitButton pendingText="Adding…">Add reminder</SubmitButton>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
