import { describe, expect, it } from "vitest";
import { average, combineDays, entryRow, healthEntrySchema, type HealthEntry } from "./entries";

const entry = (over: Partial<HealthEntry>): HealthEntry => ({
  id: Math.random().toString(36),
  date: "2026-12-20",
  kind: "sleep",
  sleepMinutes: null,
  sleepQuality: null,
  activityType: null,
  activeMinutes: null,
  steps: null,
  energy: null,
  soreness: null,
  stress: null,
  restingHeartRate: null,
  note: null,
  ...over,
});

describe("healthEntrySchema", () => {
  it("accepts a sleep entry in hours and stores minutes", () => {
    const parsed = healthEntrySchema.parse({ kind: "sleep", date: "2026-12-20", sleepHours: "7.5", sleepQuality: "4" });
    expect(entryRow(parsed)).toMatchObject({ kind: "sleep", sleep_minutes: 450, sleep_quality: 4, entry_date: "2026-12-20" });
  });

  it("treats empty form fields as missing", () => {
    const parsed = healthEntrySchema.parse({ kind: "activity", date: "2026-12-20", activeMinutes: "30", steps: "", note: "" });
    expect(entryRow(parsed)).toMatchObject({ active_minutes: 30, steps: null, note: null });
  });

  it("rejects an activity with no minutes or steps", () => {
    expect(healthEntrySchema.safeParse({ kind: "activity", date: "2026-12-20" }).success).toBe(false);
  });

  it("rejects a recovery check-in with nothing rated", () => {
    expect(healthEntrySchema.safeParse({ kind: "recovery", date: "2026-12-20", note: "tired" }).success).toBe(false);
  });

  it("rejects out-of-range values", () => {
    expect(healthEntrySchema.safeParse({ kind: "sleep", date: "2026-12-20", sleepHours: 30 }).success).toBe(false);
    expect(healthEntrySchema.safeParse({ kind: "recovery", date: "2026-12-20", energy: 9 }).success).toBe(false);
  });
});

describe("combineDays", () => {
  const range = ["2026-12-19", "2026-12-20", "2026-12-21"];

  it("prefers synced values and fills gaps with the user's own, labelled", () => {
    const days = combineDays(
      range,
      [{ date: "2026-12-19", steps: 8000, sleepHours: 7 }],
      [entry({ date: "2026-12-19", kind: "sleep", sleepMinutes: 300 }), entry({ date: "2026-12-20", kind: "sleep", sleepMinutes: 420 })],
    );
    expect(days[0].sleepHours).toEqual({ value: 7, source: "synced" });
    expect(days[1].sleepHours).toEqual({ value: 7, source: "manual" });
    expect(days[2].sleepHours).toBeNull();
  });

  it("adds up a day's activities and keeps the latest recovery check-in", () => {
    const days = combineDays(
      range,
      [],
      [
        entry({ date: "2026-12-21", kind: "recovery", energy: 4 }),
        entry({ date: "2026-12-21", kind: "recovery", energy: 2 }),
        entry({ date: "2026-12-21", kind: "activity", activeMinutes: 30, steps: 4000 }),
        entry({ date: "2026-12-21", kind: "activity", activeMinutes: 45 }),
      ],
    );
    expect(days[2]).toMatchObject({ energy: 4, activeMinutes: 75, steps: { value: 4000, source: "manual" } });
  });

  it("never invents a value", () => {
    expect(combineDays(range, [], []).every((d) => d.sleepHours === null && d.steps === null && d.activeMinutes === null)).toBe(true);
  });
});

describe("average", () => {
  it("ignores missing values", () => {
    expect(average([4, null, 2, undefined])).toBe(3);
    expect(average([null])).toBeNull();
  });
});
