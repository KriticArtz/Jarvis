import { describe, expect, it } from "vitest";
import { describeDays, reminderSchema, remindersOn, type Reminder } from "./reminders";

const r = (over: Partial<Reminder>): Reminder => ({ id: "x", title: "Stretch", remindAt: "07:30", daysOfWeek: [1, 2, 3, 4, 5, 6, 7], goalId: null, enabled: true, ...over });

describe("reminders", () => {
  it("validates the form and de-duplicates days", () => {
    const parsed = reminderSchema.parse({ title: " Stretch ", remind_at: "07:30", days_of_week: ["3", "1", "3"], goal_id: "" });
    expect(parsed).toEqual({ title: "Stretch", remind_at: "07:30", days_of_week: [1, 3], goal_id: undefined });
    expect(reminderSchema.safeParse({ title: "x", remind_at: "25:00", days_of_week: ["1"] }).success).toBe(false);
    expect(reminderSchema.safeParse({ title: "x", remind_at: "08:00", days_of_week: [] }).success).toBe(false);
  });

  it("lists only enabled reminders for the weekday, by time", () => {
    const list = [r({ id: "a", remindAt: "20:00" }), r({ id: "b", remindAt: "06:00", daysOfWeek: [6, 7] }), r({ id: "c", enabled: false }), r({ id: "d", remindAt: "07:00" })];
    expect(remindersOn(list, 1).map((x) => x.id)).toEqual(["d", "a"]);
    expect(remindersOn(list, 6).map((x) => x.id)).toEqual(["b", "d", "a"]);
  });

  it("describes the days in plain words", () => {
    expect(describeDays([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
    expect(describeDays([5, 4, 3, 2, 1])).toBe("Weekdays");
    expect(describeDays([6, 7])).toBe("Weekends");
    expect(describeDays([1, 3, 5])).toBe("Mon, Wed, Fri");
  });
});
