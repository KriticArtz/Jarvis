import { describe, expect, it } from "vitest";
import { financesArea, healthArea, lifeArea, progressArea } from "./areas";
import type { Climb } from "@/lib/progress/climb";
import type { MoneyContext } from "@/lib/money/ai-context";

const day = (date: string, o: Partial<{ sleep: number; steps: number; active: number }> = {}) => ({
  date,
  sleepHours: o.sleep != null ? { value: o.sleep, source: "manual" as const } : null,
  sleepQuality: null,
  steps: o.steps != null ? { value: o.steps, source: "synced" as const } : null,
  activeMinutes: o.active ?? null,
  energy: null,
  soreness: null,
  stress: null,
});

describe("lifeArea", () => {
  it("leads with what's next", () => {
    const a = lifeArea({ tasksPlanned: 3, tasksDone: 1, next: { title: "Team sync", start: "10:00", kind: "event" }, routinesToday: 1, remindersToday: 0, calendarConnected: true });
    expect(a.headline).toBe("Next: Team sync at 10:00 AM.");
    expect(a.stats[0]).toEqual({ label: "Tasks today", value: "1 of 3" });
    expect(a.cta).toBeNull();
  });
  it("offers to plan an empty day", () => {
    const a = lifeArea({ tasksPlanned: 0, tasksDone: 0, next: null, routinesToday: 0, remindersToday: 0, calendarConnected: false });
    expect(a.empty).toBe(true);
    expect(a.cta?.label).toBe("Plan your day");
  });
});

describe("healthArea", () => {
  it("never invents numbers when there's no data", () => {
    const a = healthArea({ today: "2026-12-24", days: [day("2026-12-23"), day("2026-12-24")], syncedFrom: [] });
    expect(a).toMatchObject({ empty: true, stats: [], source: null });
  });
  it("names its sources and flags short sleep", () => {
    const a = healthArea({ today: "2026-12-24", days: [day("2026-12-23", { active: 30 }), day("2026-12-24", { sleep: 5.5, steps: 4200 })], syncedFrom: ["Apple Health"] });
    expect(a.headline).toMatch(/Short on sleep/);
    expect(a.source).toBe("Synced from Apple Health, logged by you");
    expect(a.stats.map((s) => s.value)).toEqual(["5.5 h", "4,200", "1"]);
  });
});

describe("financesArea", () => {
  it("asks to connect when nothing is set up", () => {
    expect(financesArea(null, { banksAvailable: true }).cta?.label).toBe("Connect an account");
    expect(financesArea(null, { banksAvailable: false }).cta?.label).toBe("Set a savings goal");
  });
  it("only shows spending from connected accounts", () => {
    const m = { connectedInstitutions: 0, goals: [{ name: "Emergency fund", current: 400, target: 2000 }], budget: null, thisMonth: { spending: 0 } } as unknown as MoneyContext;
    const a = financesArea(m, { banksAvailable: true });
    expect(a.headline).toBe("Emergency fund: $400 of $2,000.");
    expect(a.stats.some((s) => s.label === "Spent this month")).toBe(false);
    expect(a.source).toBe("From what you entered");
  });
});

describe("progressArea", () => {
  const climb = { stageName: "Base Camp", stageLine: "Every climb starts here.", activeDays: 0, streak: 0 } as unknown as Climb;
  it("starts the climb with a first goal", () => {
    expect(progressArea({ climb, goals: [], weekDone: 0, weekPlanned: 0 }).cta?.href).toBe("/goals?new=1");
  });
  it("calls out goals that are behind", () => {
    const g = (pace: "behind" | "on_track") => ({ goalId: pace, current: 0, target: 3, unit: null, ratio: 0, pace, window: null, label: "" });
    expect(progressArea({ climb: { ...climb, activeDays: 3 }, goals: [g("behind"), g("on_track")], weekDone: 2, weekPlanned: 5 }).headline).toBe("1 goal needs attention this week.");
  });
});
