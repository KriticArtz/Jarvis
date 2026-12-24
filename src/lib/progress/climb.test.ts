import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/time";
import { computeClimb } from "./climb";

const today = "2026-12-22";
const days = (n: number, from = today) => Array.from({ length: n }, (_, i) => addDays(from, -i));

describe("computeClimb", () => {
  it("starts at Basecamp with no activity", () => {
    const c = computeClimb([], today);
    expect(c.stageName).toBe("Basecamp");
    expect(c.activeDays).toBe(0);
    expect(c.altitude).toBe(0);
    expect(c.streak).toBe(0);
    expect(c.toNext).toBe(4);
  });

  it("moves through the stages on active days in the last 28 days only", () => {
    expect(computeClimb(days(4), today).stageName).toBe("Building Momentum");
    expect(computeClimb(days(11), today).stageName).toBe("The Ascent");
    const top = computeClimb(days(20), today);
    expect(top.stageName).toBe("The Summit");
    expect(top.toNext).toBeNull();
    expect(top.altitude).toBe(1);
    // Days older than the window don't count.
    expect(computeClimb(days(10, addDays(today, -40)), today).activeDays).toBe(0);
  });

  it("counts the streak from yesterday when today has nothing yet", () => {
    const c = computeClimb(days(3, addDays(today, -1)), today);
    expect(c.activeToday).toBe(false);
    expect(c.streak).toBe(3);
  });

  it("keeps the streak through one rest day a week, without counting it", () => {
    // 2026-03-11 is a Wednesday: Mon, Tue, (rest Wed), Thu, Fri.
    const fri = "2026-03-13";
    const c = computeClimb(["2026-03-09", "2026-03-10", "2026-03-12", fri], fri);
    expect(c.streak).toBe(4);
    expect(c.restDays).toEqual(["2026-03-11"]);
    expect(c.activeDays).toBe(4);
  });

  it("breaks the streak on a second missed day in the same week", () => {
    const fri = "2026-03-13";
    const c = computeClimb(["2026-03-09", fri], fri);
    expect(c.streak).toBe(1);
    expect(c.restDays).toEqual([]);
  });

  it("allows one rest day in each week", () => {
    // Sun 3/8 rest (week of 3/2), Wed 3/11 rest (week of 3/9).
    const fri = "2026-03-13";
    const c = computeClimb(["2026-03-06", "2026-03-07", "2026-03-09", "2026-03-10", "2026-03-12", fri], fri);
    expect(c.streak).toBe(6);
    expect(c.restDays).toEqual(["2026-03-11", "2026-03-08"]);
  });

  it("ignores duplicate dates", () => {
    expect(computeClimb([today, today, today], today).activeDays).toBe(1);
  });
});
