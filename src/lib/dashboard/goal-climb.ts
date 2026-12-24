import type { Goal } from "@/lib/types/domain";
import { formatAmount, PERIOD_LABEL, type GoalProgressSummary } from "@/lib/progress";
import { formatShortDate } from "@/lib/time";

/*
 * Home's mountain: one active goal at a time, its camps derived from the
 * goal's own target, the climber placed by its real logged progress. Nothing
 * here moves without a progress entry behind it (a finished task linked to the
 * goal logs one; so does logging progress by hand).
 */

export interface ClimbCamp {
  /** Position on the trail, 0 (start) to 1 (summit). */
  at: number;
  label: string;
}

export interface ClimbGoal {
  id: string;
  title: string;
  /** 0..1, or null when the goal has no numeric target to measure. */
  ratio: number | null;
  /** The big number: "42%", "1 of 3". */
  headline: string;
  /** The line beside it: "to the summit · due Mar 31". */
  detail: string;
  pace: GoalProgressSummary["pace"];
  /** Long-term (one summit) or daily (repeats every day, week or month). */
  horizon: "long_term" | "daily";
  camps: ClimbCamp[];
}

const amount = (n: number, unit: string | null) => formatAmount(Math.round(n * 100) / 100, unit);

export function climbGoal(goal: Goal, s: GoalProgressSummary | undefined): ClimbGoal {
  const target = goal.target_value != null ? Number(goal.target_value) : null;
  const base = { id: goal.id, title: goal.title, pace: s?.pace ?? "not_applicable", horizon: goal.goal_type === "recurring" ? "daily" : "long_term" } as const;

  if (!s || !target || target <= 0 || s.ratio == null) {
    return {
      ...base,
      ratio: null,
      headline: "Not measured yet",
      detail: "Give it a target and the climb starts counting.",
      camps: [
        { at: 0, label: "Start" },
        { at: 1, label: "Summit" },
      ],
    };
  }

  const recurring = goal.goal_type === "recurring" && goal.period;
  const small = Number.isInteger(target) && target >= 2 && target <= 7;
  const steps = small ? Array.from({ length: target - 1 }, (_, i) => (i + 1) / target) : [0.25, 0.5, 0.75];
  const label = (q: number) => (small && recurring ? `${Math.round(q * target)} of ${target}` : amount(target * q, goal.target_unit));
  const camps: ClimbCamp[] = [
    { at: 0, label: "Start" },
    ...steps.map((q) => ({ at: q, label: label(q) })),
    { at: 1, label: recurring ? `${amount(target, goal.target_unit)} ${PERIOD_LABEL[goal.period!]}` : goal.due_date ? `${amount(target, goal.target_unit)} by ${formatShortDate(goal.due_date)}` : amount(target, goal.target_unit) },
  ];

  if (recurring) {
    const unit = goal.target_unit && goal.target_unit !== "times" ? goal.target_unit : "";
    return {
      ...base,
      ratio: s.ratio,
      headline: `${Math.round(s.current * 100) / 100} of ${target}`,
      detail: [unit, PERIOD_LABEL[goal.period!]].filter(Boolean).join(" "),
      camps,
    };
  }
  return {
    ...base,
    ratio: s.ratio,
    headline: `${Math.round(s.ratio * 100)}%`,
    detail: `to the summit${goal.due_date ? ` · due ${formatShortDate(goal.due_date)}` : ""}`,
    camps,
  };
}

/** Active goals, long-term first, each group in the person's own order (rank), each as a climb. */
export function climbGoals(goals: Goal[], summaries: Map<string, GoalProgressSummary>): ClimbGoal[] {
  return [...goals]
    .filter((g) => g.status === "active")
    .sort((a, b) => Number(a.goal_type === "recurring") - Number(b.goal_type === "recurring") || a.rank - b.rank)
    .map((g) => climbGoal(g, summaries.get(g.id)));
}
