import { z } from "zod";
import type { DB } from "@/lib/data/db";

/*
 * Health information the user types in themselves (public.health_entries).
 * It works with no device connected. Synced numbers (Apple Health, Health
 * Connect) always win for a day; a hand-logged value only fills a day that
 * has no synced value, and every value carries its source so the UI can say
 * "Synced" or "Logged by you". Nothing is estimated.
 */

export const HEALTH_ENTRY_KINDS = ["sleep", "activity", "recovery"] as const;
export type HealthEntryKind = (typeof HEALTH_ENTRY_KINDS)[number];

export const ACTIVITY_TYPES = ["walk", "run", "ride", "swim", "strength", "yoga", "sport", "other"] as const;
export const ACTIVITY_LABEL: Record<(typeof ACTIVITY_TYPES)[number], string> = {
  walk: "Walk",
  run: "Run",
  ride: "Ride",
  swim: "Swim",
  strength: "Strength",
  yoga: "Yoga",
  sport: "Sport",
  other: "Other",
};

export interface HealthEntry {
  id: string;
  date: string;
  kind: HealthEntryKind;
  sleepMinutes: number | null;
  sleepQuality: number | null;
  activityType: string | null;
  activeMinutes: number | null;
  steps: number | null;
  energy: number | null;
  soreness: number | null;
  stress: number | null;
  restingHeartRate: number | null;
  note: string | null;
}

const scale = z.coerce.number().int().min(1).max(5);
const optional = <T extends z.ZodTypeAny>(s: T) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), s.optional());
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a day.");
const note = optional(z.string().trim().max(500, "Keep the note under 500 characters."));

export const healthEntrySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("sleep"),
    date,
    sleepHours: z.coerce.number({ message: "Enter how long you slept." }).min(0, "Enter how long you slept.").max(24, "That's more than a day."),
    sleepQuality: optional(scale),
    note,
  }),
  z
    .object({
      kind: z.literal("activity"),
      date,
      activityType: optional(z.enum(ACTIVITY_TYPES)),
      activeMinutes: optional(z.coerce.number().int().min(0).max(1440, "That's more than a day.")),
      steps: optional(z.coerce.number().int().min(0).max(200000, "That's more steps than we accept for one day.")),
      note,
    })
    .refine((v) => v.activeMinutes != null || v.steps != null, { message: "Enter minutes, steps, or both." }),
  z
    .object({
      kind: z.literal("recovery"),
      date,
      energy: optional(scale),
      soreness: optional(scale),
      stress: optional(scale),
      restingHeartRate: optional(z.coerce.number().int().min(25, "Check the heart rate.").max(220, "Check the heart rate.")),
      note,
    })
    .refine((v) => v.energy != null || v.soreness != null || v.stress != null || v.restingHeartRate != null, {
      message: "Rate at least one thing.",
    }),
]);
export type HealthEntryInput = z.infer<typeof healthEntrySchema>;

/** The row to insert for a validated entry (user_id is added by the caller). */
export function entryRow(input: HealthEntryInput) {
  const base = { entry_date: input.date, kind: input.kind, note: input.note ?? null };
  switch (input.kind) {
    case "sleep":
      return { ...base, sleep_minutes: Math.round(input.sleepHours * 60), sleep_quality: input.sleepQuality ?? null };
    case "activity":
      return { ...base, activity_type: input.activityType ?? null, active_minutes: input.activeMinutes ?? null, steps: input.steps ?? null };
    case "recovery":
      return {
        ...base,
        energy: input.energy ?? null,
        soreness: input.soreness ?? null,
        stress: input.stress ?? null,
        resting_heart_rate: input.restingHeartRate ?? null,
      };
  }
}

const COLUMNS =
  "id, entry_date, kind, sleep_minutes, sleep_quality, activity_type, active_minutes, steps, energy, soreness, stress, resting_heart_rate, note, created_at";

/** The user's own entries since a date, newest first. */
export async function loadHealthEntries(db: DB, userId: string, since: string): Promise<HealthEntry[]> {
  const { data, error } = await db
    .from("health_entries")
    .select(COLUMNS)
    .eq("user_id", userId)
    .gte("entry_date", since)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(400);
  if (error) throw new Error("Failed to load health entries");
  return (data ?? []).map((r) => ({
    id: r.id as string,
    date: r.entry_date as string,
    kind: r.kind as HealthEntryKind,
    sleepMinutes: (r.sleep_minutes as number | null) ?? null,
    sleepQuality: (r.sleep_quality as number | null) ?? null,
    activityType: (r.activity_type as string | null) ?? null,
    activeMinutes: (r.active_minutes as number | null) ?? null,
    steps: (r.steps as number | null) ?? null,
    energy: (r.energy as number | null) ?? null,
    soreness: (r.soreness as number | null) ?? null,
    stress: (r.stress as number | null) ?? null,
    restingHeartRate: (r.resting_heart_rate as number | null) ?? null,
    note: (r.note as string | null) ?? null,
  }));
}

export type Source = "synced" | "manual";
export interface Sourced<T> {
  value: T;
  source: Source;
}

export interface DayHealth {
  date: string;
  sleepHours: Sourced<number> | null;
  sleepQuality: number | null;
  steps: Sourced<number> | null;
  activeMinutes: number | null;
  energy: number | null;
  soreness: number | null;
  stress: number | null;
}

interface SyncedDay {
  date: string;
  steps: number | null;
  sleepHours: number | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * One row per date in `range`: synced values where they exist, otherwise the
 * user's own. A day's activity entries add up (a walk and a gym session); for
 * sleep and recovery the latest entry of the day counts. `entries` must be
 * newest first, as loadHealthEntries returns them.
 */
export function combineDays(range: string[], synced: SyncedDay[], entries: HealthEntry[]): DayHealth[] {
  const syncedBy = new Map(synced.map((d) => [d.date, d]));
  return range.map((date) => {
    const mine = entries.filter((e) => e.date === date);
    const sleep = mine.find((e) => e.kind === "sleep" && e.sleepMinutes != null) ?? null;
    const recovery = mine.find((e) => e.kind === "recovery") ?? null;
    const activity = mine.filter((e) => e.kind === "activity");
    const manualSteps = activity.some((e) => e.steps != null) ? activity.reduce((a, e) => a + (e.steps ?? 0), 0) : null;
    const minutes = activity.some((e) => e.activeMinutes != null) ? activity.reduce((a, e) => a + (e.activeMinutes ?? 0), 0) : null;
    const s = syncedBy.get(date);
    return {
      date,
      sleepHours:
        s?.sleepHours != null
          ? { value: s.sleepHours, source: "synced" }
          : sleep
            ? { value: round1((sleep.sleepMinutes as number) / 60), source: "manual" }
            : null,
      sleepQuality: sleep?.sleepQuality ?? null,
      steps: s?.steps != null ? { value: s.steps, source: "synced" } : manualSteps != null ? { value: manualSteps, source: "manual" } : null,
      activeMinutes: minutes,
      energy: recovery?.energy ?? null,
      soreness: recovery?.soreness ?? null,
      stress: recovery?.stress ?? null,
    };
  });
}

/** Average of the non-null values, or null when there are none. */
export function average(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
