import { describe, expect, it } from "vitest";
import { groupByLocalDay } from "@/lib/integrations/calendar/local";
import { appleCalendarSyncSchema, MAX_EVENTS, toEventRow } from "./schema";

const event = {
  id: "E1:2027-01-04T09:00:00Z",
  calendarId: "cal-1",
  title: "  Dentist  ",
  startsAt: "2027-01-04T09:00:00-05:00",
  endsAt: "2027-01-04T10:00:00-05:00",
  allDay: false,
};
const batch = (events: unknown[], from = "2026-12-28T00:00:00Z", to = "2027-02-03T00:00:00Z") => ({ from, to, events });

describe("Apple Calendar sync payload", () => {
  it("accepts a normal batch and trims titles", () => {
    const res = appleCalendarSyncSchema.safeParse(batch([event]));
    expect(res.success).toBe(true);
    expect(res.data!.events[0].title).toBe("Dentist");
  });

  it("refuses windows over 45 days, reversed windows and unknown fields", () => {
    expect(appleCalendarSyncSchema.safeParse(batch([event], "2026-12-01T00:00:00Z", "2027-02-01T00:00:00Z")).success).toBe(false);
    expect(appleCalendarSyncSchema.safeParse(batch([event], "2027-01-10T00:00:00Z", "2027-01-01T00:00:00Z")).success).toBe(false);
    expect(appleCalendarSyncSchema.safeParse(batch([{ ...event, notes: "private" }])).success).toBe(false);
    expect(appleCalendarSyncSchema.safeParse({ ...batch([event]), provider: "x" }).success).toBe(false);
  });

  it("refuses events that end before they start, and oversized batches", () => {
    expect(appleCalendarSyncSchema.safeParse(batch([{ ...event, endsAt: "2027-01-04T08:00:00-05:00" }])).success).toBe(false);
    expect(appleCalendarSyncSchema.safeParse(batch(Array.from({ length: MAX_EVENTS + 1 }, (_, i) => ({ ...event, id: `E${i}` })))).success).toBe(false);
  });

  it("stores events read-only, in UTC, with all-day dates", () => {
    const row = toEventRow(appleCalendarSyncSchema.parse(batch([event])).events[0]);
    expect(row).toMatchObject({ provider: "apple_calendar", provider_event_id: event.id, calendar_id: "cal-1", starts_at: "2027-01-04T14:00:00.000Z", is_organizer: false, is_busy: true, start_date: null });
    const allDay = toEventRow(
      appleCalendarSyncSchema.parse(batch([{ ...event, title: "", allDay: true, startsAt: "2027-01-05T00:00:00Z", endsAt: "2027-01-06T00:00:00Z", startDate: "2027-01-05", endDate: "2027-01-06", isBusy: false }])).events[0],
    );
    expect(allDay).toMatchObject({ title: "Busy", all_day: true, start_date: "2027-01-05", end_date: "2027-01-06", is_busy: false });
  });

  it("shows Apple events as not editable on the Calendar page", () => {
    const row = { id: "00000000-0000-0000-0000-000000000001", ...toEventRow(appleCalendarSyncSchema.parse(batch([event])).events[0]) };
    const [day] = groupByLocalDay([row], "America/New_York", "2027-01-04", 1);
    expect(day.events[0]).toMatchObject({ title: "Dentist", editable: false, source: "apple", start: "09:00" });
  });
});
