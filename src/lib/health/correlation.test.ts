import { describe, expect, it } from "vitest";
import { correlate } from "./correlation";

const days = [
  { date: "d1", steps: 9000, sleepHours: 7.5 },
  { date: "d2", steps: 8000, sleepHours: 7 },
  { date: "d3", steps: 10000, sleepHours: 8 },
  { date: "d4", steps: 3000, sleepHours: 6 },
  { date: "d5", steps: 4000, sleepHours: null },
  { date: "d6", steps: 5000, sleepHours: 6 },
];

describe("correlate", () => {
  it("compares active and other days", () => {
    const c = correlate(days, new Set(["d1", "d2", "d3"]), "steps");
    expect(c).toMatchObject({ activeAvg: 9000, restAvg: 4000, activeDays: 3, restDays: 3 });
  });
  it("says nothing without enough days on each side", () => {
    expect(correlate(days, new Set(["d1", "d2", "d3"]), "sleep")).toBeNull();
  });
});
