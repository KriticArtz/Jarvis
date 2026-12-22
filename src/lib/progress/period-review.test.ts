import { describe, expect, it } from "vitest";
import { parseAnchor, periodBounds, summarizePeriod } from "./period-review";

describe("periodBounds", () => {
  it("gives a month with its neighbours and whether it is still running", () => {
    const b = periodBounds("month", "2026-11-14", "2026-12-22");
    expect(b).toMatchObject({ start: "2026-11-01", end: "2026-11-30", label: "November 2026", prevStart: "2026-10-01", nextStart: "2026-12-01", current: false });
    const c = periodBounds("month", "2026-12-22", "2026-12-22");
    expect(c).toMatchObject({ nextStart: null, current: true });
  });

  it("gives a year", () => {
    expect(periodBounds("year", "2025-06-01", "2026-12-22")).toMatchObject({ start: "2025-01-01", end: "2025-12-31", label: "2025", nextStart: "2026-01-01", current: false });
  });
});

describe("parseAnchor", () => {
  it("falls back to today for anything odd or in the future", () => {
    expect(parseAnchor("2026-02-30", "2026-12-22")).toBe("2026-12-22");
    expect(parseAnchor("2027-01-01", "2026-12-22")).toBe("2026-12-22");
    expect(parseAnchor(["x"], "2026-12-22")).toBe("2026-12-22");
    expect(parseAnchor("2026-03-05", "2026-12-22")).toBe("2026-03-05");
  });
});

describe("summarizePeriod", () => {
  it("counts only the period, up to today", () => {
    const bounds = periodBounds("month", "2026-12-01", "2026-12-05");
    const s = summarizePeriod({
      bounds,
      today: "2026-12-05",
      tasks: [
        { task_date: "2026-12-01", status: "done" },
        { task_date: "2026-12-02", status: "pending" },
        { task_date: "2026-12-03", status: "skipped" },
        { task_date: "2026-11-30", status: "done" },
      ],
      activeDates: ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-04"],
      goals: [
        { id: "g1", title: "Read", status: "active", completed_at: null },
        { id: "g2", title: "5k", status: "completed", completed_at: "2026-12-03T10:00:00Z" },
      ],
      entries: [
        { goal_id: "g1", logged_for: "2026-12-01" },
        { goal_id: "g1", logged_for: "2026-12-02" },
        { goal_id: "g2", logged_for: "2026-11-02" },
      ],
    });
    expect(s).toMatchObject({ days: 5, activeDays: 3, planned: 2, done: 1, followThrough: 0.5, longestStreak: 2 });
    expect(s.goalsCompleted).toEqual([{ id: "g2", title: "5k" }]);
    expect(s.mostLogged).toEqual([{ id: "g1", title: "Read", logs: 2 }]);
    expect(s.buckets.reduce((a, b) => a + b.days, 0)).toBe(5);
  });

  it("has no ratios when nothing was planned", () => {
    const bounds = periodBounds("year", "2026-01-01", "2026-12-22");
    const s = summarizePeriod({ bounds, today: "2026-12-22", tasks: [], activeDates: [], goals: [], entries: [] });
    expect(s.followThrough).toBeNull();
    expect(s.buckets).toHaveLength(12);
  });
});
