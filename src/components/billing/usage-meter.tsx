import { ProgressBar } from "@/components/ui/progress-bar";
import { PLAN_LIMITS, type Tier } from "@/lib/billing/plans";

interface UsageView {
  advisorToday: number;
  advisorMonth: number;
  textsMonth: number;
  banks: number;
}

function Row({ label, used, limit, unit, note }: { label: string; used: number; limit: number; unit: string; note?: string }) {
  const off = limit <= 0;
  return (
    <li className="py-3.5 first:pt-0 last:pb-0">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="text-[15px] font-medium">{label}</p>
        <p className="text-[14px] tabular-nums text-muted">{off ? "Pro" : `${used.toLocaleString("en-US")} of ${limit.toLocaleString("en-US")} ${unit}`}</p>
      </div>
      <ProgressBar value={off ? 0 : used / limit} tone={!off && used >= limit ? "warning" : "accent"} label={`${label}: ${off ? "not on this plan" : `${used} of ${limit}`}`} />
      {note ? <p className="mt-1.5 text-[13px] text-muted">{note}</p> : null}
    </li>
  );
}

/** The usage meter: what's been used against the plan's limits. Counts come from the person's own records. */
export function UsageMeter({ tier, usage }: { tier: Tier; usage: UsageView }) {
  const L = PLAN_LIMITS[tier];
  return (
    <ul className="divide-y divide-hairline">
      <Row label="Advisor messages today" used={usage.advisorToday} limit={L.advisorPerDay} unit="today" note="Refreshes at midnight." />
      <Row label="Advisor messages this month" used={usage.advisorMonth} limit={L.advisorPerMonth} unit="this month" />
      <Row label="Texts this month" used={usage.textsMonth} limit={L.textsPerMonth} unit="texts" note={L.textsPerMonth > 0 ? "Counted both ways: texts Arovenna sends and texts you send." : undefined} />
      <Row label="Linked banks" used={usage.banks} limit={L.banks} unit="banks" note="Manual accounts and spending are always free." />
    </ul>
  );
}
