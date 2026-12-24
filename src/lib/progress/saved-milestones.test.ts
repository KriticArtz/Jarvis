import { describe, expect, it } from "vitest";
import type { Goal } from "@/lib/types/domain";
import { computeClimb } from "./climb";
import { milestoneCandidates } from "./saved-milestones";

const goal = (over: Partial<Goal>): Goal =>
  ({
    id: "g1",
    user_id: "u",
    title: "Run 100 km",
    description: null,
    category: "fitness",
    goal_type: "one_time",
    target_value: 100,
    target_unit: "km",
    period: null,
    due_date: null,
    priority: "medium",
    status: "active",
    rank: 0,
    completed_at: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...over,
  }) as Goal;

const today = "2026-12-22";
const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 11, 22 - i)).toISOString().slice(0, 10));

describe("milestoneCandidates", () => {
  it("offers only what was really reached", () => {
    const c = milestoneCandidates({
      goals: [goal({})],
      entries: [{ goal_id: "g1", amount: 55, logged_for: "2026-12-01" }],
      climb: computeClimb([], today),
      today,
      saved: [],
    });
    expect(c.map((x) => x.title)).toEqual(["Run 100 km · 25% · 25 km", "Run 100 km · 50% · 50 km"]);
  });

  it("includes stages and streaks the user is on, and skips saved ones", () => {
    const climb = computeClimb(days(12), today);
    const c = milestoneCandidates({ goals: [], entries: [], climb, today, saved: [{ kind: "stage", title: "Reached Building Momentum" }] });
    expect(c.map((x) => x.title)).toEqual(["Reached The Ascent", "7-day streak"]);
  });

  it("offers a completed goal once", () => {
    const c = milestoneCandidates({ goals: [goal({ status: "completed" })], entries: [], climb: computeClimb([], today), today, saved: [] });
    expect(c).toEqual([{ kind: "goal", title: "Completed · Run 100 km", goalId: "g1", detail: "Goal completed" }]);
  });
});
