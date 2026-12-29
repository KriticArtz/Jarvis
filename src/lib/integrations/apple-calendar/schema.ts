import { z } from "zod";

/**
 * Apple Calendar events sent by the Arovenna iPhone app (EventKit). Websites
 * can't sign in to iCloud calendars, so the phone reads them and syncs a
 * window of events here. Only titles, times, location and busy/free are
 * accepted: no notes, attendees or URLs.
 */
export const APPLE_CALENDAR_PROVIDER = "apple_calendar" as const;

/** Longest window one sync may cover (the app sends the past 7 and next 30 days). */
export const MAX_WINDOW_DAYS = 45;
export const MAX_EVENTS = 1500;
/** Request body limit for /sync. */
export const MAX_SYNC_BYTES = 1024 * 1024;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const isoDateTime = z.iso.datetime({ offset: true });
const clip = (max: number) => z.string().transform((s) => s.trim().slice(0, max));

export const appleEventSchema = z
  .object({
    /** Unique per occurrence, e.g. `${eventIdentifier}:${occurrenceStart}`. */
    id: z.string().trim().min(1).max(1024),
    calendarId: z.string().trim().min(1).max(1024),
    title: clip(300),
    startsAt: isoDateTime,
    endsAt: isoDateTime,
    allDay: z.boolean(),
    startDate: isoDate.optional(),
    endDate: isoDate.optional(),
    timeZone: z.string().trim().max(64).nullable().optional(),
    location: clip(300).nullable().optional(),
    isBusy: z.boolean().optional(),
  })
  .strict()
  .refine((e) => Date.parse(e.endsAt) >= Date.parse(e.startsAt), "endsAt must not be before startsAt");

export const appleCalendarSyncSchema = z
  .object({
    from: isoDateTime,
    to: isoDateTime,
    events: z.array(appleEventSchema).max(MAX_EVENTS),
  })
  .strict()
  .refine((b) => Date.parse(b.to) > Date.parse(b.from), "to must be after from")
  .refine((b) => Date.parse(b.to) - Date.parse(b.from) <= MAX_WINDOW_DAYS * 86_400_000, `The window can be at most ${MAX_WINDOW_DAYS} days`);

export type AppleCalendarSyncInput = z.infer<typeof appleCalendarSyncSchema>;
export type AppleEventInput = z.infer<typeof appleEventSchema>;

/** Database row for one event (connection and user filled in by the store). */
export function toEventRow(e: AppleEventInput) {
  const untitled = e.title === "" ? "Busy" : e.title;
  return {
    provider: APPLE_CALENDAR_PROVIDER,
    provider_event_id: e.id,
    calendar_id: e.calendarId,
    title: untitled,
    starts_at: new Date(e.startsAt).toISOString(),
    ends_at: new Date(e.endsAt).toISOString(),
    all_day: e.allDay,
    start_date: e.allDay ? (e.startDate ?? e.startsAt.slice(0, 10)) : null,
    end_date: e.allDay ? (e.endDate ?? e.endsAt.slice(0, 10)) : null,
    timezone: e.timeZone ?? null,
    location: e.location || null,
    status: "confirmed" as const,
    is_busy: e.isBusy ?? true,
    // Read-only in Arovenna: changes are made in Apple Calendar.
    is_organizer: false,
    attendee_count: 0,
    color_id: null,
    recurring_event_id: null,
  };
}
