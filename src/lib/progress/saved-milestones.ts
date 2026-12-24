import type { DB } from "@/lib/data/db";
import type { Goal } from "@/lib/types/domain";
import { STAGES, type Climb } from "./climb";
import { goalMilestones } from "./milestones";

/*
 * Saved milestones (public.saved_milestones) and the reached-but-unsaved
 * milestones Arovenna can offer to keep. Candidates come only from real
 * progress: a one-time goal's quarter marks, a completed goal, a mountain
 * stage reached now, or a streak the user is on now.
 */

export interface SavedMilestone {
  id: string;
  kind: "goal" | "stage" | "personal";
  title: string;
  note: string | null;
  goalId: string | null;
  achievedOn: string;
}

export interface MilestoneCandidate {
  kind: "goal" | "stage";
  title: string;
  goalId: string | null;
  detail: string;
}

export async function loadSavedMilestones(db: DB, userId: string): Promise<SavedMilestone[]> {
  const { data, error } = await db
    .from("saved_milestones")
    .select("id, kind, title, note, goal_id, achieved_on")
    .eq("user_id", userId)
    .order("achieved_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Failed to load milestones");
  return (data ?? []).map((r) => ({
    id: r.id as string,
    kind: r.kind as SavedMilestone["kind"],
    title: r.title as string,
    note: (r.note as string | null) ?? null,
    goalId: (r.goal_id as string | null) ?? null,
    achievedOn: r.achieved_on as string,
  }));
}

const STREAKS = [7, 30, 100];

export function milestoneCandidates(input: {
  goals: Goal[];
  entries: { goal_id: string; amount: number | string; logged_for: string }[];
  climb: Climb;
  today: string;
  saved: Pick<SavedMilestone, "kind" | "title">[];
}): MilestoneCandidate[] {
  const out: MilestoneCandidate[] = [];
  for (const g of input.goals) {
    if (g.status === "completed") {
      out.push({ kind: "goal", title: `Completed · ${g.title}`, goalId: g.id, detail: "Goal completed" });
      continue;
    }
    if (g.goal_type !== "one_time" || g.status !== "active") continue;
    for (const m of goalMilestones(g, input.entries, input.today)) {
      if (m.reached) out.push({ kind: "goal", title: `${g.title} · ${m.label}`, goalId: g.id, detail: "Goal milestone reached" });
    }
  }
  for (let i = 1; i <= input.climb.stage; i++) {
    out.push({ kind: "stage", title: `Reached ${STAGES[i].name}`, goalId: null, detail: "Mountain stage" });
  }
  for (const n of STREAKS) {
    if (input.climb.streak >= n) out.push({ kind: "stage", title: `${n}-day streak`, goalId: null, detail: "Consistency" });
  }
  const savedKeys = new Set(input.saved.map((s) => `${s.kind}|${s.title}`));
  return out.filter((c) => !savedKeys.has(`${c.kind}|${c.title}`));
}
