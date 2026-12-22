"use client";

import { useOptimistic, useTransition } from "react";
import { Activity, Bed, HeartPulse, Trash2 } from "lucide-react";
import { deleteHealthEntry } from "@/lib/actions/health";
import { ACTIVITY_LABEL, type HealthEntry } from "@/lib/health/entries";
import { IconButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const fmtDay = (d: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

function describe(e: HealthEntry): string {
  const bits: string[] = [];
  if (e.kind === "sleep") {
    if (e.sleepMinutes != null) bits.push(`${Math.round((e.sleepMinutes / 60) * 10) / 10} h slept`);
    if (e.sleepQuality != null) bits.push(`quality ${e.sleepQuality}/5`);
  } else if (e.kind === "activity") {
    bits.push(e.activityType ? (ACTIVITY_LABEL[e.activityType as keyof typeof ACTIVITY_LABEL] ?? "Activity") : "Activity");
    if (e.activeMinutes != null) bits.push(`${e.activeMinutes} min`);
    if (e.steps != null) bits.push(`${e.steps.toLocaleString("en-US")} steps`);
  } else {
    if (e.energy != null) bits.push(`energy ${e.energy}/5`);
    if (e.stress != null) bits.push(`stress ${e.stress}/5`);
    if (e.soreness != null) bits.push(`soreness ${e.soreness}/5`);
    if (e.restingHeartRate != null) bits.push(`${e.restingHeartRate} bpm resting`);
  }
  return bits.join(" · ");
}

const ICON = { sleep: Bed, activity: Activity, recovery: HeartPulse };

/** The user's own recent entries, newest first, each removable. */
export function HealthEntryList({ entries }: { entries: HealthEntry[] }) {
  const [list, remove] = useOptimistic(entries, (cur, id: string) => cur.filter((e) => e.id !== id));
  const [, start] = useTransition();
  const toast = useToast();
  if (!list.length) return <p className="text-[14px] text-muted">Nothing logged yet. Entries you add appear here and in the charts above.</p>;
  return (
    <ul className="divide-y divide-hairline">
      {list.map((e) => {
        const Icon = ICON[e.kind];
        return (
          <li key={e.id} className="flex items-center gap-3 py-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-ink">
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{describe(e)}</p>
              <p className="truncate text-[12.5px] text-muted">
                {fmtDay(e.date)}
                {e.note ? ` · ${e.note}` : ""}
              </p>
            </div>
            <IconButton
              aria-label={`Delete ${e.kind} entry from ${fmtDay(e.date)}`}
              onClick={() =>
                start(async () => {
                  remove(e.id);
                  const res = await deleteHealthEntry(e.id);
                  if (!res.ok) toast({ title: "Couldn't delete that entry", tone: "danger" });
                })
              }
            >
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </li>
        );
      })}
    </ul>
  );
}
