import { addDays } from "@/lib/time";

/*
 * "What if I put aside more?" for savings goals: month by month, each goal
 * gets its own monthly amount, and the extra goes to the first goal still
 * open; when a goal is reached, everything it was getting rolls on to the
 * next. Pure arithmetic on the person's own goals; an estimate, never a promise.
 */

export interface WhatIfGoal {
  name: string;
  current: number;
  target: number;
  /** The goal's own monthly amount; null when none is set. */
  monthly: number | null;
  targetDate: string | null;
}

export interface WhatIfResult {
  name: string;
  /** Months until reached at the current amounts; null when it never gets there. */
  baseMonths: number | null;
  /** Months with the extra. */
  newMonths: number | null;
  baseDate: string | null;
  newDate: string | null;
  /** Whether it lands by its target date (null without one or without a projection). */
  baseOnTime: boolean | null;
  newOnTime: boolean | null;
}

const HORIZON = 240;

function simulate(goals: WhatIfGoal[], extra: number): (number | null)[] {
  const left = goals.map((g) => Math.max(0, g.target - g.current));
  const done: (number | null)[] = left.map((l) => (l <= 0 ? 0 : null));
  let carry = 0;
  for (let m = 1; m <= HORIZON && done.some((d) => d == null); m++) {
    let pool = extra + carry;
    for (let i = 0; i < goals.length; i++) {
      if (done[i] != null) continue;
      let pay = goals[i].monthly ?? 0;
      if (pool > 0) {
        pay += pool;
        pool = 0;
      }
      const before = left[i];
      left[i] -= pay;
      if (left[i] <= 0) {
        // Part-way through the month it was reached.
        done[i] = m - 1 + before / pay;
        // What this goal was getting moves on to the next open goal from next month.
        carry += goals[i].monthly ?? 0;
        pool += -left[i];
        left[i] = 0;
      }
    }
  }
  return done;
}

export function whatIf(goals: WhatIfGoal[], extraMonthly: number, today: string): WhatIfResult[] {
  const base = simulate(goals, 0);
  const next = simulate(goals, Math.max(0, extraMonthly));
  const date = (m: number | null) => (m == null ? null : addDays(today, Math.round(m * 30.44)));
  return goals.map((g, i) => {
    const baseDate = date(base[i]);
    const newDate = date(next[i]);
    return {
      name: g.name,
      baseMonths: base[i],
      newMonths: next[i],
      baseDate,
      newDate,
      baseOnTime: g.targetDate && baseDate ? baseDate <= g.targetDate : null,
      newOnTime: g.targetDate && newDate ? newDate <= g.targetDate : null,
    };
  });
}
