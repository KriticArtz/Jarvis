import { describe, expect, it } from "vitest";
import type { Goal } from "@/lib/types/domain";
import { daysLeft, goalMilestones } from "./milestones";

const base: Goal = {
  id: "g",
  user_id: "u",
  title: "Save",
  description: null,
  category: "money",
  goal_type: "one_time",
  target_value: 1000,
  target_unit: "dollars",
  period: null,
  due_date: "2026-12-31",
  priority: "high",
  rank: 1,
  status: "active",
  completed_at: null,
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
};

describe("goalMilestones", () => {
  it("marks quarter milestones from real progress", () => {
    const m = goalMilestones(base, [{ goal_id: "g", amount: 600, logged_for: "2026-12-01" }], "2026-12-22");
    expect(m.map((x) => x.reached)).toEqual([true, true, false, false]);
  });

  it("has none without a numeric target", () => {
    expect(goalMilestones({ ...base, target_value: null }, [], "2026-12-22")).toEqual([]);
  });

  it("lists recent periods for recurring goals, oldest first", () => {
    const g: Goal = { ...base, goal_type: "recurring", target_value: 2, target_unit: "times", period: "week" };
    const entries = [
      { goal_id: "g", amount: 1, logged_for: "2026-12-15" },
      { goal_id: "g", amount: 1, logged_for: "2026-12-16" },
      { goal_id: "g", amount: 1, logged_for: "2026-12-22" },
    ];
    const m = goalMilestones(g, entries, "2026-12-22", 3);
    expect(m).toHaveLength(3);
    expect(m[2]).toMatchObject({ current: true, reached: false });
    expect(m[1].reached).toBe(true);
  });
});

describe("daysLeft", () => {
  it("counts down and goes negative when overdue", () => {
    expect(daysLeft(base, "2026-12-22")).toBe(9);
    expect(daysLeft(base, "2027-01-02")).toBe(-2);
    expect(daysLeft({ due_date: null }, "2026-12-22")).toBeNull();
  });
});
