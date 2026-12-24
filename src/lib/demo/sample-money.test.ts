import { describe, expect, it } from "vitest";
import { cashFlow } from "@/lib/money/summary";
import { sampleRecurring, sampleTransactions } from "./sample-money";

describe("simulated demo spending", () => {
  const today = "2026-12-23";
  it("stays on or before today and covers three months", () => {
    const txns = sampleTransactions(today);
    expect(txns.every((t) => t.date <= today)).toBe(true);
    expect(new Set(txns.map((t) => t.date.slice(0, 7)))).toEqual(new Set(["2026-10", "2026-11", "2026-12"]));
  });
  it("adds up to a believable month", () => {
    const m = cashFlow(sampleTransactions(today), "last_month", today);
    expect(m.income).toBe(3730);
    expect(m.spending).toBeGreaterThan(1800);
    expect(m.spending).toBeLessThan(m.income);
  });
  it("puts each bill's next date after today", () => {
    for (const r of sampleRecurring(today)) expect(r.nextExpectedDate! > today).toBe(true);
  });
});
