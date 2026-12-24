import { describe, expect, it } from "vitest";
import { detectFocus, firstPlanSchema, fromModelPlan, goalFromWords, milestonesFor, nextRuleAction, parseAmount, rulePlan, type ModelPlan } from "./first-plan";

describe("rulePlan focus", () => {
  it("prefers an area the person both wrote about and picked", () => {
    const plan = rulePlan({
      text: "I work night shifts as a nurse and want to run a 5k by spring and stop spending so much on takeout.",
      focus: ["fitness", "finances"],
      timeline: "6m",
    } as Parameters<typeof rulePlan>[0]);
    expect(plan.focus).toBe("fitness");
    expect(plan.alsoGoals.map((g) => g.category)).toContain("money");
  });
});

describe("detectFocus", () => {
  it("finds every area in the order mentioned", () => {
    expect(detectFocus("I want to get in better shape, become more disciplined and start saving money.")).toEqual(["fitness", "habits", "finances"]);
  });
  it("returns nothing for text without signals", () => {
    expect(detectFocus("something new")).toEqual([]);
  });
});

describe("parseAmount", () => {
  it("reads dollar amounts", () => {
    expect(parseAmount("save $2,500 by June")).toBe(2500);
    expect(parseAmount("put away 3k dollars")).toBe(3000);
    expect(parseAmount("save $5k")).toBe(5000);
    expect(parseAmount("save more")).toBeNull();
  });
});

describe("goalFromWords", () => {
  it("strips the lead-in and keeps the first intention", () => {
    expect(goalFromWords("I want to finally start my side project, and travel more")).toBe("Finally start my side project");
  });
});

describe("rulePlan", () => {
  it("builds a valid, measurable plan from natural language", () => {
    const plan = rulePlan({ focus: ["fitness"], text: "I want to get back into shape", timeline: "90d" });
    expect(firstPlanSchema.parse(plan)).toBeTruthy();
    expect(plan.focus).toBe("fitness");
    expect(plan.goal).toMatchObject({ goal_type: "recurring", target_value: 3, period: "week" });
    expect(plan.firstAction.title).toMatch(/30-minute workout/);
    expect(plan.milestones).toHaveLength(3);
    expect(plan.source).toBe("rules");
  });

  it("offers the other goals someone mentioned", () => {
    const plan = rulePlan({ focus: [], text: "I want to get in better shape, become more disciplined and start saving money.", timeline: "6m" });
    expect(plan.focus).toBe("fitness");
    expect(plan.alsoGoals.map((g) => g.category)).toEqual(["personal", "money"]);
  });

  it("uses the amount someone names", () => {
    const plan = rulePlan({ focus: ["finances"], text: "save $2,000 for an emergency fund", timeline: "1y" });
    expect(plan.goal).toMatchObject({ title: "Save $2,000", target_value: 2000, goal_type: "one_time" });
    expect(plan.milestones[2]).toBe("$2,000 saved by your deadline");
  });

  it("keeps their words when no area fits", () => {
    const plan = rulePlan({ focus: ["other"], text: "I want to finally start my side project", timeline: "none" });
    expect(plan.goal.title).toBe("Finally start my side project");
  });

  it("suggests a different first action on request", () => {
    const first = rulePlan({ focus: ["fitness"], text: "get fit", timeline: "30d" }).firstAction.title;
    const next = nextRuleAction("fitness", [first]);
    expect(next.title).not.toBe(first);
  });
});

describe("milestonesFor", () => {
  it("scales recurring milestones to the timeline", () => {
    const m = milestonesFor({ title: "Read", category: "reading", goal_type: "recurring", target_value: 20, target_unit: "minutes", period: "day" }, "minutes", "30d");
    expect(m[0]).toBe("20 minutes a day for your first two weeks");
    expect(m[2]).toBe("560 minutes in total by your deadline");
  });
});

describe("fromModelPlan", () => {
  const model: ModelPlan = {
    focus: "fitness",
    goal: { title: "Three workouts a week", category: "fitness", goal_type: "recurring", target_value: 3, target_unit: "workouts", period: "week" },
    milestones: ["a", "b", "c", "d"],
    first_action: { title: "30-minute workout", minutes: 300 },
    habit: { title: "Workout", days: [5, 1, 3, 3, 9], time: "07:00" },
    weekly_priority: "Three slots",
    support: ["x"],
    why: "Because.",
    also_goals: [],
  };
  it("tidies and accepts a sound plan", () => {
    const plan = fromModelPlan(model)!;
    expect(plan.milestones).toHaveLength(3);
    expect(plan.firstAction.minutes).toBe(240);
    expect(plan.habit.days).toEqual([1, 3, 5]);
    expect(plan.source).toBe("ai");
  });
  it("rejects a broken plan so the rules take over", () => {
    expect(fromModelPlan({ ...model, habit: { ...model.habit, time: "7am" } })).toBeNull();
    expect(fromModelPlan(null)).toBeNull();
  });
});
