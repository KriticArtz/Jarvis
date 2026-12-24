"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { saveHealthEntry } from "@/lib/actions/health";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

/*
 * Log health straight from Home with one tap: last night's sleep, how your
 * energy is, or a short walk. Each tap saves a real hand-logged entry
 * (labelled "Logged by you" everywhere), exactly as the Health page's form
 * does, and the area card updates.
 */

type Row = { key: string; label: string; options: { label: string; fields: Record<string, string> }[] };

const ROWS: Row[] = [
  {
    key: "sleep",
    label: "Last night",
    options: ["5", "6", "7", "8", "9"].map((h) => ({ label: `${h} h`, fields: { kind: "sleep", sleepHours: h } })),
  },
  {
    key: "energy",
    label: "Energy",
    options: [
      { label: "Low", fields: { kind: "recovery", energy: "2" } },
      { label: "Okay", fields: { kind: "recovery", energy: "3" } },
      { label: "Good", fields: { kind: "recovery", energy: "4" } },
      { label: "Great", fields: { kind: "recovery", energy: "5" } },
    ],
  },
  {
    key: "move",
    label: "Moved",
    options: [
      { label: "20-min walk", fields: { kind: "activity", activityType: "walk", activeMinutes: "20" } },
      { label: "30-min workout", fields: { kind: "activity", activityType: "strength", activeMinutes: "30" } },
    ],
  },
];

export function HealthQuickLog({ today, logged = [] }: { today: string; logged?: string[] }) {
  const [done, setDone] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function save(row: Row, opt: Row["options"][number]) {
    const fd = new FormData();
    fd.set("date", today);
    for (const [k, v] of Object.entries(opt.fields)) fd.set(k, v);
    start(async () => {
      const res = await saveHealthEntry({ ok: false }, fd);
      if (!res.ok) {
        toast({ title: res.error ?? "Couldn't save that.", tone: "danger" });
        return;
      }
      setDone((d) => ({ ...d, [row.key]: opt.label }));
      toast({ title: `${row.key === "sleep" ? "Sleep" : row.key === "energy" ? "Energy" : "Activity"} logged`, tone: "success" });
      router.refresh();
    });
  }

  return (
    <div className="relative z-10 mt-4 flex flex-col gap-2.5 border-t border-hairline pt-4" aria-busy={pending}>
      <p className="text-[12px] font-medium text-muted">Log in one tap</p>
      {ROWS.map((row) => {
        const chosen = done[row.key] ?? null;
        const already = !chosen && logged.includes(row.key);
        return (
          <div key={row.key} className="flex items-center gap-2">
            <span className="w-[68px] shrink-0 text-[12px] text-muted">{row.label}</span>
            {chosen || already ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-gold-ink">
                <Check className="size-3.5" strokeWidth={3} aria-hidden />
                {chosen ? `${chosen} · logged` : "Logged today"}
              </span>
            ) : (
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {row.options.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    disabled={pending}
                    onClick={() => save(row, opt)}
                    className={cn(
                      "min-h-8 rounded-full border border-hairline bg-surface px-2.5 text-[12px] font-medium transition-colors hover:border-gold/60 hover:text-gold-ink disabled:opacity-60",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
