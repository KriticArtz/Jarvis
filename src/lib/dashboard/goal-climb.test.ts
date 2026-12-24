import { describe, expect, it } from "vitest";
import type { Goal } from "@/lib/types/domain";
import { summarizeGoalProgress } from "@/lib/progress";
import { climbGoal, climbGoals } from "./goal-climb";

const today = "2026-12-23";
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: "g1",
  user_id: "u",
  title: "Save $1,000",
  description: null,
  category: "finance",
  goal_type: "one_time",
  target_value: 1000,
  target_unit: "dollars",
  period: null,
  due_date: "2027-03-31",
  priority: "medium",
  rank: 0,
  status: "active",
  completed_at: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  ...over,
});

describe("climbGoal", () => {
  it("places a one-time goal by its real progress, with quarter camps", () => {
    const g = goal();
    const c = climbGoal(g, summarizeGoalProgress(g, [{ goal_id: "g1", amount: 520, logged_for: "2026-12-10" }], today));
    expect(c.ratio).toBeCloseTo(0.52);
    expect(c.headline).toBe("52%");
    expect(c.detail).toBe("to the summit · due Mar 31");
    expect(c.camps.map((x) => x.at)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(c.camps.at(-1)?.label).toBe("$1000 by Mar 31");
  });

  it("gives a small weekly target one camp per session", () => {
    const g = goal({ goal_type: "recurring", period: "week", target_value: 3, target_unit: "times", due_date: null });
    const c = climbGoal(g, summarizeGoalProgress(g, [{ goal_id: "g1", amount: 1, logged_for: "2026-12-22" }], today));
    expect(c.headline).toBe("1 of 3");
    expect(c.detail).toBe("this week");
    expect(c.camps.map((x) => x.label)).toEqual(["Start", "1 of 3", "2 of 3", "3 times this week"]);
  });

  it("doesn't invent progress for a goal without a target", () => {
    const g = goal({ target_value: null });
    const c = climbGoal(g, summarizeGoalProgress(g, [], today));
    expect(c.ratio).toBeNull();
    expect(c.camps).toHaveLength(2);
  });

  it("keeps the person's order and skips goals that aren't active", () => {
    const list = climbGoals([goal({ id: "b", rank: 2 }), goal({ id: "a", rank: 1 }), goal({ id: "c", status: "paused" as Goal["status"] })], new Map());
    expect(list.map((g) => g.id)).toEqual(["a", "b"]);
  });

  it("puts long-term goals before daily ones", () => {
    const list = climbGoals([goal({ id: "d", rank: 0, goal_type: "recurring", period: "day" }), goal({ id: "l", rank: 5 })], new Map());
    expect(list.map((g) => [g.id, g.horizon])).toEqual([
      ["l", "long_term"],
      ["d", "daily"],
    ]);
  });
});
