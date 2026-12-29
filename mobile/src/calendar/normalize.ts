/**
 * Apple Calendar events (read on the phone with EventKit) → the payload the
 * server's /api/integrations/apple-calendar/sync takes. Pure, so it is tested
 * without a device. The batch is the full truth for its window.
 */
export interface RawCalendarEvent {
  id: string;
  calendarId: string;
  title: string | null;
  location: string | null;
  startDate: string | Date;
  endDate: string | Date;
  allDay: boolean;
  timeZone: string | null;
  availability: string | null;
  status: string | null;
}

export interface CalendarSyncEvent {
  id: string;
  calendarId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  startDate?: string;
  endDate?: string;
  timeZone?: string;
  location?: string;
  isBusy?: boolean;
}

export interface CalendarSyncPayload {
  from: string;
  to: string;
  events: CalendarSyncEvent[];
}

export const PAST_DAYS = 7;
export const FUTURE_DAYS = 30;
export const MAX_EVENTS = 1500;
const MAX_TEXT = 300;
const MAX_ID = 1024;

const iso = (d: string | Date) => new Date(d).toISOString();
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** YYYY-MM-DD of a date as seen in a time zone. */
export function dayIn(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** The window: the past 7 days through the next 30. */
export function calendarWindow(now: Date): { from: Date; to: Date } {
  return { from: new Date(now.getTime() - PAST_DAYS * 86_400_000), to: new Date(now.getTime() + FUTURE_DAYS * 86_400_000) };
}

export function buildCalendarPayload(raw: RawCalendarEvent[], window: { from: Date; to: Date }, deviceTimeZone: string): CalendarSyncPayload {
  const seen = new Set<string>();
  const events: CalendarSyncEvent[] = [];
  for (const e of raw) {
    if (e.status === "canceled") continue;
    const start = new Date(e.startDate);
    const end = new Date(e.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) continue;
    // One id per occurrence, so recurring events don't collide.
    const id = clip(`${e.id}:${start.toISOString()}`, MAX_ID);
    if (seen.has(id)) continue;
    seen.add(id);
    const ev: CalendarSyncEvent = {
      id,
      calendarId: clip(e.calendarId, MAX_ID),
      title: clip((e.title ?? "").trim() || "Busy", MAX_TEXT),
      startsAt: iso(start),
      endsAt: iso(end),
      allDay: e.allDay,
    };
    if (e.allDay) {
      // EventKit gives all-day events as local midnights; the end is the last moment of the last day.
      const tz = e.timeZone || deviceTimeZone;
      ev.startDate = dayIn(start, tz);
      const endDay = new Date(end.getTime() - 1);
      const last = dayIn(endDay < start ? start : endDay, tz);
      const next = new Date(`${last}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      ev.endDate = next.toISOString().slice(0, 10);
    }
    if (e.timeZone) ev.timeZone = e.timeZone;
    const location = (e.location ?? "").trim();
    if (location) ev.location = clip(location, MAX_TEXT);
    if (e.availability === "free") ev.isBusy = false;
    events.push(ev);
    if (events.length >= MAX_EVENTS) break;
  }
  return { from: iso(window.from), to: iso(window.to), events };
}
