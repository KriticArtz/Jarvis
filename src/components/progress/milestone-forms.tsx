"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { Bookmark, Check, Plus, Trash2 } from "lucide-react";
import type { ActionResult } from "@/lib/actions/result";
import { deleteMilestone, saveMilestone } from "@/lib/actions/milestones";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/field";
import { Button, IconButton } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { useToast } from "@/components/ui/toast";

/** One-tap save for a milestone Arovenna derived from real progress. */
export function SaveCandidate({ kind, title, goalId }: { kind: "goal" | "stage"; title: string; goalId: string | null }) {
  const toast = useToast();
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await saveMilestone(prev, fd);
    toast(res.ok ? { title: "Milestone saved", tone: "success" } : { title: res.error ?? "Couldn't save that", tone: "danger" });
    return res;
  }, { ok: false });
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="title" value={title} />
      {goalId ? <input type="hidden" name="goal_id" value={goalId} /> : null}
      <SubmitButton size="sm" variant="secondary" disabled={state.ok} pendingText="Saving…">
        {state.ok ? <Check className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
        {state.ok ? "Saved" : "Save"}
      </SubmitButton>
    </form>
  );
}

/** Write down a personal milestone (a first 5k, a promotion, a hard week survived). */
export function PersonalMilestoneForm({ today, goals }: { today: string; goals: { id: string; title: string }[] }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  const toast = useToast();
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await saveMilestone(prev, fd);
    if (res.ok) {
      toast({ title: "Milestone saved", tone: "success" });
      setKey((k) => k + 1);
      setOpen(false);
    }
    return res;
  }, { ok: false });
  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden /> Add a milestone
      </Button>
    );
  }
  const err = state.fieldErrors ?? {};
  return (
    <form key={key} action={action} className="flex animate-fade-in flex-col gap-4" noValidate>
      <input type="hidden" name="kind" value="personal" />
      <Field label="What did you reach?" htmlFor="m-title" error={err.title}>
        <Input id="m-title" name="title" maxLength={140} placeholder="e.g. Ran my first 5k" autoFocus />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="When" htmlFor="m-date" error={err.achieved_on}>
          <Input id="m-date" name="achieved_on" type="date" defaultValue={today} max={today} />
        </Field>
        <Field label="Goal" htmlFor="m-goal" hint="Optional">
          <Select id="m-goal" name="goal_id" defaultValue="">
            <option value="">None</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="A note for future you" htmlFor="m-note" error={err.note} hint="Optional">
        <Textarea id="m-note" name="note" rows={3} maxLength={1000} />
      </Field>
      {state.error && !state.ok ? <FormMessage>{state.error}</FormMessage> : null}
      <div className="flex gap-2">
        <SubmitButton pendingText="Saving…">Save milestone</SubmitButton>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export interface TimelineItem {
  id: string;
  title: string;
  note: string | null;
  kind: string;
  date: string;
  goal: string | null;
}

const fmt = (d: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const KIND_LABEL: Record<string, string> = { goal: "Goal", stage: "Climb", personal: "Personal" };

/** The saved milestones as a vertical trail, newest first. */
export function MilestoneTimeline({ items }: { items: TimelineItem[] }) {
  const [list, remove] = useOptimistic(items, (cur, id: string) => cur.filter((i) => i.id !== id));
  const [, start] = useTransition();
  const toast = useToast();
  return (
    <ol className="relative ml-3 border-l border-[color-mix(in_oklab,var(--gold)_45%,transparent)]">
      {list.map((m) => (
        <li key={m.id} className="relative pb-6 pl-6 last:pb-0">
          <span aria-hidden className="absolute -left-[7px] top-1.5 size-3.5 rounded-full border-2 border-surface-raised bg-brand-gradient" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="type-num text-[12px] text-muted">
                {fmt(m.date)} · {KIND_LABEL[m.kind] ?? m.kind}
                {m.goal ? ` · ${m.goal}` : ""}
              </p>
              <p className="type-display mt-0.5 text-[20px] leading-snug">{m.title}</p>
              {m.note ? <p className="mt-1 max-w-[60ch] text-[14px] text-muted">{m.note}</p> : null}
            </div>
            <IconButton
              aria-label={`Remove “${m.title}”`}
              onClick={() =>
                start(async () => {
                  remove(m.id);
                  const res = await deleteMilestone(m.id);
                  if (!res.ok) toast({ title: "Couldn't remove that milestone", tone: "danger" });
                })
              }
            >
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </div>
        </li>
      ))}
    </ol>
  );
}
