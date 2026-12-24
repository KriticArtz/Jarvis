import { categoryLabel } from "@/lib/money/categories";
import { money } from "@/lib/money/format";
import { budgetStatus, cashFlow, paceSentence } from "@/lib/money/summary";
import { sampleRecurring, sampleTransactions } from "@/lib/demo/sample-money";
import { formatShortDate } from "@/lib/time";
import { cn } from "@/lib/cn";

/**
 * The demo's spending, simulated in memory (no bank, account or transaction
 * exists) and run through the same summary code as real accounts. Labelled
 * as simulated at the top, and only ever shown in demo sessions.
 */
export function SimulatedSpending({ today, budgets }: { today: string; budgets: { category: string; monthlyAmount: number }[] }) {
  const txns = sampleTransactions(today);
  const recurring = sampleRecurring(today);
  const month = cashFlow(txns, "this_month", today);
  const status = budgetStatus(budgets, txns, today, recurring);
  const upcoming = recurring
    .filter((r) => r.nextExpectedDate && r.nextExpectedDate > today)
    .sort((a, b) => a.nextExpectedDate!.localeCompare(b.nextExpectedDate!))
    .slice(0, 4);

  return (
    <section aria-labelledby="sim-title" className="rounded-panel border border-dashed border-gold/50 bg-surface-raised p-6 shadow-card sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sim-title" className="type-display text-[30px] leading-tight">
          This month&apos;s spending
        </h2>
        <span className="rounded-full border border-gold/60 px-3 py-1 text-[12px] font-semibold text-gold-ink">Simulated · no bank connected</span>
      </div>
      <p className="mt-2 max-w-[62ch] text-[14px] text-muted">
        Sample transactions for Alex, made up for the demo and never stored. In your own account these come read-only from the accounts you connect.
      </p>

      <dl className="type-num mt-6 grid grid-cols-3 gap-4 border-y border-hairline py-5">
        <div>
          <dt className="text-[12px] uppercase tracking-[0.08em] text-muted">Income</dt>
          <dd className="mt-1 text-[22px] font-semibold">{money(month.income)}</dd>
        </div>
        <div>
          <dt className="text-[12px] uppercase tracking-[0.08em] text-muted">Spending</dt>
          <dd className="mt-1 text-[22px] font-semibold">{money(month.spending)}</dd>
        </div>
        <div>
          <dt className="text-[12px] uppercase tracking-[0.08em] text-muted">Net</dt>
          <dd className="mt-1 text-[22px] font-semibold">{money(month.net, { sign: true })}</dd>
        </div>
      </dl>

      <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-2">
        <div>
          <h3 className="text-[14px] font-semibold">Budget</h3>
          {status.total ? <p className="mt-1 text-[14px] text-muted">{paceSentence(status.total.pace)} {money(status.total.spent)} of {money(status.total.budget)} so far.</p> : null}
          <ul className="mt-4 flex flex-col gap-3">
            {[...(status.total ? [status.total] : []), ...status.categories].map((l) => (
              <li key={l.category}>
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span>{l.category === "total" ? "Everything" : categoryLabel(l.category)}</span>
                  <span className="type-num text-muted">
                    {money(l.spent)} / {money(l.budget)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div className={cn("h-full rounded-full", l.pace === "over" ? "bg-danger" : l.pace === "ahead" ? "bg-gold" : "bg-accent")} style={{ width: `${Math.min(100, (l.spent / l.budget) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-[14px] font-semibold">Where it went</h3>
          <ul className="mt-3 flex flex-col gap-2 text-[14px]">
            {month.categories.slice(0, 5).map((c) => (
              <li key={c.category} className="flex justify-between gap-3">
                <span>{categoryLabel(c.category)}</span>
                <span className="type-num text-muted">{money(c.amount)}</span>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 text-[14px] font-semibold">Coming up</h3>
          <ul className="mt-3 flex flex-col gap-2 text-[14px]">
            {upcoming.map((r) => (
              <li key={r.merchantName} className="flex justify-between gap-3">
                <span>
                  {r.merchantName} <span className="text-muted">· {formatShortDate(r.nextExpectedDate!)}</span>
                </span>
                <span className="type-num text-muted">{money(r.averageAmount)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
