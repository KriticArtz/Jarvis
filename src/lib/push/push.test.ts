import { describe, expect, it } from "vitest";
import { duePushes, nextStep } from "./schedule";
import { deviceRow, registerDeviceSchema } from "./devices";
import type { Reminder } from "@/lib/reminders";

const prefs = {
  morning_checkin_enabled: true,
  morning_checkin_time: "08:00",
  evening_checkin_enabled: true,
  evening_checkin_time: "20:30",
  task_reminders_enabled: true,
  quiet_hours_start: "22:00",
  quiet_hours_end: "07:00",
};
const tz = "America/Chicago";
const task = (id: string, over: Partial<{ title: string; scheduled_start: string | null; status: "pending" | "done" | "skipped"; is_priority: boolean }> = {}) => ({
  id,
  title: `Task ${id}`,
  scheduled_start: null,
  status: "pending" as const,
  is_priority: false,
  ...over,
});
const reminder = (over: Partial<Reminder> = {}): Reminder => ({ id: "r1", title: "Take vitamins", remindAt: "07:30", daysOfWeek: [1, 2, 3, 4, 5, 6, 7], goalId: null, enabled: true, ...over });

describe("nextStep", () => {
  it("picks the first pending priority task, earliest timed first", () => {
    const tasks = [task("a"), task("b", { is_priority: true, scheduled_start: "15:00" }), task("c", { is_priority: true, scheduled_start: "09:00" }), task("d", { is_priority: true, status: "done" })];
    expect(nextStep(tasks)?.id).toBe("c");
  });
  it("falls back to any pending task, then to nothing", () => {
    expect(nextStep([task("a", { status: "done" }), task("b")])?.id).toBe("b");
    expect(nextStep([task("a", { status: "done" })])).toBeNull();
  });
});

describe("duePushes", () => {
  it("sends today's next step at the morning check-in time, in the user's timezone", () => {
    // 13:05 UTC = 08:05 in Chicago (CDT), a Tuesday.
    const due = duePushes({ now: new Date("2026-09-29T13:05:00Z"), windowMinutes: 15, timeZone: tz, prefs, todayTasks: [task("x", { title: "Run 3 km", is_priority: true, scheduled_start: "18:00" })], reminders: [] });
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ kind: "morning_checkin", title: "Today's next step", body: "Run 3 km · 6:00 PM", dedupeKey: "push:morning:2026-09-29", relatedTaskId: "x", path: "/dashboard" });
  });

  it("nudges before a timed priority task and sends the evening check-in", () => {
    const tasks = [task("x", { title: "Gym", is_priority: true, scheduled_start: "18:30" }), task("y", { status: "done" })];
    const before = duePushes({ now: new Date("2026-09-29T23:20:00Z"), windowMinutes: 15, timeZone: tz, prefs, todayTasks: tasks, reminders: [] });
    expect(before.map((d) => [d.kind, d.dedupeKey])).toEqual([["task_reminder", "push:task:x"]]);
    const evening = duePushes({ now: new Date("2026-09-30T01:35:00Z"), windowMinutes: 15, timeZone: tz, prefs, todayTasks: tasks, reminders: [] });
    expect(evening.map((d) => d.kind)).toEqual(["evening_checkin"]);
    expect(evening[0].body).toContain("1 of 2");
  });

  it("sends the user's own reminders on their days, even in quiet hours", () => {
    // 12:35 UTC = 07:35 Chicago, Tuesday (ISO 2).
    const now = new Date("2026-09-29T12:35:00Z");
    const due = duePushes({ now, windowMinutes: 15, timeZone: tz, prefs: { ...prefs, quiet_hours_end: "09:00" }, todayTasks: [], reminders: [reminder()] });
    expect(due).toEqual([expect.objectContaining({ kind: "reminder", title: "Take vitamins", dedupeKey: "push:reminder:r1:2026-09-29" })]);
    expect(duePushes({ now, windowMinutes: 15, timeZone: tz, prefs, todayTasks: [], reminders: [reminder({ daysOfWeek: [6, 7] })] })).toEqual([]);
    expect(duePushes({ now, windowMinutes: 15, timeZone: tz, prefs, todayTasks: [], reminders: [reminder({ enabled: false })] })).toEqual([]);
  });

  it("respects the toggles and quiet hours for check-ins", () => {
    const now = new Date("2026-09-29T13:05:00Z");
    expect(duePushes({ now, windowMinutes: 15, timeZone: tz, prefs: { ...prefs, morning_checkin_enabled: false }, todayTasks: [], reminders: [] })).toEqual([]);
    expect(duePushes({ now, windowMinutes: 15, timeZone: tz, prefs: { ...prefs, quiet_hours_end: "09:00" }, todayTasks: [], reminders: [] })).toEqual([]);
    expect(duePushes({ now, windowMinutes: 15, timeZone: tz, prefs: null, todayTasks: [], reminders: [] })).toEqual([]);
  });
});

describe("registerDeviceSchema", () => {
  it("accepts an Expo token from the phone app", () => {
    const d = registerDeviceSchema.parse({ kind: "expo", token: "ExponentPushToken[abcdefghijklmnop]", platform: "ios" });
    expect(deviceRow("u1", d)).toMatchObject({ user_id: "u1", kind: "expo", platform: "ios", p256dh: null });
  });
  it("accepts a browser subscription and stores its keys", () => {
    const d = registerDeviceSchema.parse({ kind: "web", endpoint: "https://fcm.googleapis.com/fcm/send/abc123", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } });
    expect(deviceRow("u1", d)).toMatchObject({ kind: "web", token: "https://fcm.googleapis.com/fcm/send/abc123", platform: "web" });
  });
  it("refuses anything else, including a user id in the body", () => {
    expect(registerDeviceSchema.safeParse({ kind: "expo", token: "not-a-token", platform: "ios" }).success).toBe(false);
    expect(registerDeviceSchema.safeParse({ kind: "web", endpoint: "http://insecure.example/x", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }).success).toBe(false);
    expect(registerDeviceSchema.safeParse({ kind: "expo", token: "ExponentPushToken[abcdefghijklmnop]", platform: "ios", user_id: "someone" }).success).toBe(false);
  });
});
