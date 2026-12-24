import { describe, expect, it } from "vitest";
import { whatIf } from "./what-if";

const today = "2026-01-01";

describe("whatIf", () => {
  it("projects each goal at its own monthly amount", () => {
    const [r] = whatIf([{ name: "Fund", current: 0, target: 600, monthly: 100, targetDate: null }], 0, today);
    expect(r.baseMonths).toBe(6);
    expect(r.newMonths).toBe(6);
  });

  it("sends the extra to the first open goal and rolls it on when that goal is reached", () => {
    const goals = [
      { name: "A", current: 0, target: 300, monthly: 100, targetDate: null },
      { name: "B", current: 0, target: 1000, monthly: 100, targetDate: null },
    ];
    const [a, b] = whatIf(goals, 50, today);
    expect(a.baseMonths).toBe(3);
    expect(a.newMonths).toBe(2);
    expect(b.baseMonths).toBe(6.5); // 3 months at 100, then 200 a month
    expect(b.newMonths!).toBeLessThan(b.baseMonths!);
  });

  it("gives a goal without a monthly amount a date only once there's extra", () => {
    const [r] = whatIf([{ name: "Laptop", current: 100, target: 500, monthly: null, targetDate: null }], 0, today);
    expect(r.baseMonths).toBeNull();
    expect(whatIf([{ name: "Laptop", current: 100, target: 500, monthly: null, targetDate: null }], 100, today)[0].newMonths).toBe(4);
  });

  it("checks the target date", () => {
    const [r] = whatIf([{ name: "Fund", current: 520, target: 1000, monthly: 150, targetDate: "2026-03-31" }], 50, today);
    expect(r.baseOnTime).toBe(false);
    expect(r.newOnTime).toBe(true);
  });

  it("treats a reached goal as done now", () => {
    expect(whatIf([{ name: "Done", current: 500, target: 500, monthly: 50, targetDate: null }], 0, today)[0].baseMonths).toBe(0);
  });
});
