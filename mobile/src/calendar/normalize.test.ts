import { describe, expect, it } from "vitest";
import { buildCalendarPayload, calendarWindow, MAX_EVENTS, type RawCalendarEvent } from "./normalize";

const ev = (over: Partial<RawCalendarEvent> = {}): RawCalendarEvent => ({
  id: "EK-1",
  calendarId: "cal-home",
  title: "Dentist",
  location: null,
  startDate: "2026-12-30T15:00:00.000Z",
  endDate: "2026-12-30T16:00:00.000Z",
  allDay: false,
  timeZone: "America/Chicago",
  availability: "busy",
  status: "confirmed",
  ...over,
});
const window = calendarWindow(new Date("2026-12-29T12:00:00Z"));

describe("Apple Calendar → sync payload", () => {
  it("covers the past 7 days and the next 30, within the server's 45-day limit", () => {
    const p = buildCalendarPayload([], window, "UTC");
    expect(p.from).toBe("2026-12-22T12:00:00.000Z");
    expect(p.to).toBe("2027-01-28T12:00:00.000Z");
    expect((Date.parse(p.to) - Date.parse(p.from)) / 86_400_000).toBeLessThanOrEqual(45);
  });

  it("gives each occurrence its own id and keeps only what the server takes", () => {
    const p = buildCalendarPayload([ev(), ev({ startDate: "2027-01-06T15:00:00.000Z", endDate: "2027-01-06T16:00:00.000Z" }), ev()], window, "UTC");
    expect(p.events.map((e) => e.id)).toEqual(["EK-1:2026-12-30T15:00:00.000Z", "EK-1:2027-01-06T15:00:00.000Z"]);
    expect(p.events[0]).toEqual({ id: "EK-1:2026-12-30T15:00:00.000Z", calendarId: "cal-home", title: "Dentist", startsAt: "2026-12-30T15:00:00.000Z", endsAt: "2026-12-30T16:00:00.000Z", allDay: false, timeZone: "America/Chicago" });
  });

  it("drops cancelled events, marks free time, trims long text", () => {
    const p = buildCalendarPayload([ev({ status: "canceled" }), ev({ id: "EK-2", availability: "free", title: " x".repeat(400), location: "  Room 4 " })], window, "UTC");
    expect(p.events).toHaveLength(1);
    expect(p.events[0].isBusy).toBe(false);
    expect(p.events[0].title.length).toBe(300);
    expect(p.events[0].location).toBe("Room 4");
  });

  it("sends all-day events with local dates, end exclusive", () => {
    // A two-day all-day event in Chicago: Dec 31 and Jan 1.
    const p = buildCalendarPayload([ev({ allDay: true, startDate: "2026-12-31T06:00:00.000Z", endDate: "2027-01-02T05:59:59.000Z" })], window, "UTC");
    expect(p.events[0]).toMatchObject({ allDay: true, startDate: "2026-12-31", endDate: "2027-01-02" });
  });

  it("never sends more than the server accepts", () => {
    const many = Array.from({ length: MAX_EVENTS + 10 }, (_, i) => ev({ id: `EK-${i}` }));
    expect(buildCalendarPayload(many, window, "UTC").events).toHaveLength(MAX_EVENTS);
  });
});
