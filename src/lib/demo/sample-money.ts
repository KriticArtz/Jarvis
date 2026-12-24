import type { MoneyRecurring, MoneyTxn } from "@/lib/money/summary";
import { addDaysIso, daysInMonth, monthKey } from "@/lib/money/summary";

/*
 * Simulated spending for the demo's Finances page. Built in memory for each
 * page view and never stored: no bank connection, account or transaction is
 * created, and the page labels it as simulated. It runs through the same
 * summary code as real accounts, so the demo shows what the real thing does.
 */

const ACCOUNT = "demo-simulated";

const MONTHLY: { day: number; name: string; category: string; amount: number }[] = [
  { day: 1, name: "Rent", category: "housing", amount: -1150 },
  { day: 3, name: "Phone plan", category: "utilities", amount: -45 },
  { day: 5, name: "Streaming", category: "entertainment", amount: -16 },
  { day: 8, name: "Electric", category: "utilities", amount: -64 },
  { day: 12, name: "Gym membership", category: "health", amount: -39 },
  { day: 18, name: "Design software", category: "services", amount: -28 },
  { day: 22, name: "Course tuition", category: "other", amount: -180 },
];

const VARIABLE: { every: number; offset: number; name: string; category: string; amount: number }[] = [
  { every: 7, offset: 1, name: "Grocery store", category: "groceries", amount: -86 },
  { every: 4, offset: 2, name: "Coffee shop", category: "dining", amount: -7 },
  { every: 9, offset: 4, name: "Takeout", category: "dining", amount: -31 },
  { every: 6, offset: 3, name: "Transit", category: "transportation", amount: -22 },
  { every: 14, offset: 6, name: "Movies", category: "entertainment", amount: -24 },
  { every: 11, offset: 5, name: "Online order", category: "shopping", amount: -48 },
];

/** Three months of simulated transactions up to `today`, newest first. */
export function sampleTransactions(today: string): MoneyTxn[] {
  const out: MoneyTxn[] = [];
  const month0 = `${today.slice(0, 7)}-01`;
  const start = addDaysIso(addDaysIso(month0, -1).slice(0, 7) + "-01", -1).slice(0, 7) + "-01";
  let n = 0;
  const push = (date: string, name: string, category: string, amount: number) =>
    out.push({ id: `sim-${n++}`, date, amount, category, merchantKey: name.toLowerCase().replace(/\s+/g, "-"), merchantName: name, pending: false, accountId: ACCOUNT });
  for (let d = start, i = 0; d <= today; d = addDaysIso(d, 1), i++) {
    const day = Number(d.slice(8, 10));
    if (day === 1 || day === 15) push(d, "Paycheck", "income", 1640);
    if (day === 20 && monthKey(d) !== monthKey(today)) push(d, "Design client", "income", 450);
    for (const m of MONTHLY) if (m.day === day) push(d, m.name, m.category, m.amount);
    for (const v of VARIABLE) if (i % v.every === v.offset) push(d, v.name, v.category, v.amount + ((i * 7) % 9) - 4);
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** The fixed monthly payments, as recurring bills with their next date. */
export function sampleRecurring(today: string): (MoneyRecurring & { merchantKey: string })[] {
  const ym = today.slice(0, 7);
  const day = Number(today.slice(8, 10));
  return MONTHLY.map((m) => {
    const thisMonth = `${ym}-${String(Math.min(m.day, daysInMonth(ym))).padStart(2, "0")}`;
    const next = m.day > day ? thisMonth : addDaysIso(thisMonth, daysInMonth(ym));
    return { merchantName: m.name, merchantKey: m.name.toLowerCase().replace(/\s+/g, "-"), category: m.category, frequency: "monthly", averageAmount: -m.amount, status: "active", nextExpectedDate: next };
  });
}
