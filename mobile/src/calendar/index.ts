import { Platform } from "react-native";
import * as Calendar from "expo-calendar";
import * as SecureStore from "expo-secure-store";
import { api, ApiError } from "../api";
import { buildCalendarPayload, calendarWindow } from "./normalize";

/**
 * Apple Calendar on iPhone: read-only, through EventKit. Apple has no web
 * sign-in for iCloud calendars, so the phone reads the events (past 7 days,
 * next 30) and sends them to Arovenna, like health sync. Android users
 * connect Google Calendar on the web instead (reading the phone's calendar
 * there would duplicate those events).
 */
const LAST_SYNC_KEY = "arovenna.calendar.lastSync";
const MIN_FOREGROUND_SYNC_MINUTES = 30;

export const calendarSupported = Platform.OS === "ios";

export type CalendarResult = { ok: true; message: string } | { ok: false; message: string };

const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export async function calendarPermission(): Promise<"granted" | "denied" | "undetermined"> {
  const p = await Calendar.getCalendarPermissions();
  return p.granted ? "granted" : p.canAskAgain ? "undetermined" : "denied";
}

async function readEvents() {
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const window = calendarWindow(new Date());
  if (!calendars.length) return buildCalendarPayload([], window, deviceTimeZone());
  const events = await Calendar.listEvents(calendars, window.from, window.to);
  return buildCalendarPayload(
    events.map((e) => ({
      id: e.id,
      calendarId: e.calendarId,
      title: e.title ?? null,
      location: e.location ?? null,
      startDate: e.startDate,
      endDate: e.endDate,
      allDay: e.allDay,
      timeZone: e.timeZone || null,
      availability: (e.availability as string | undefined) ?? null,
      status: (e.status as string | undefined) ?? null,
    })),
    window,
    deviceTimeZone(),
  );
}

export async function syncCalendarNow(): Promise<CalendarResult> {
  if (!calendarSupported) return { ok: false, message: "Use Google Calendar on the web." };
  if ((await calendarPermission()) !== "granted") return { ok: false, message: "Calendar access is off. Allow it in Settings → Privacy & Security → Calendars → Arovenna." };
  try {
    const payload = await readEvents();
    let res: { saved: number };
    try {
      res = await api.calendarSync(payload);
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 409) throw err;
      await api.calendarConnect();
      res = await api.calendarSync(payload);
    }
    await SecureStore.setItemAsync(LAST_SYNC_KEY, new Date().toISOString());
    const n = typeof res.saved === "number" ? res.saved : payload.events.length;
    return { ok: true, message: `Synced ${n} event${n === 1 ? "" : "s"}.` };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return { ok: false, message: "Please sign in again." };
    return { ok: false, message: "Couldn't sync your calendar right now. Try again in a moment." };
  }
}

export async function connectCalendar(): Promise<CalendarResult> {
  if (!calendarSupported) return { ok: false, message: "Use Google Calendar on the web." };
  const p = await Calendar.requestCalendarPermissions();
  if (!p.granted) return { ok: false, message: "Arovenna needs calendar access to show your events. You can allow it in Settings → Privacy & Security → Calendars." };
  try {
    await api.calendarConnect();
  } catch {
    return { ok: false, message: "Couldn't connect right now. Check your connection and try again." };
  }
  return syncCalendarNow();
}

export async function disconnectCalendar(): Promise<CalendarResult> {
  await api.calendarDisconnect();
  await SecureStore.deleteItemAsync(LAST_SYNC_KEY);
  return { ok: true, message: "Disconnected. Arovenna deleted the calendar events it had stored." };
}

/** On open / foreground, at most every 30 minutes, once connected from this phone. */
export async function syncCalendarIfDue(): Promise<void> {
  if (!calendarSupported) return;
  const last = await SecureStore.getItemAsync(LAST_SYNC_KEY);
  if (!last || Date.now() - Date.parse(last) < MIN_FOREGROUND_SYNC_MINUTES * 60_000) return;
  await syncCalendarNow().catch(() => null);
}

export async function forgetCalendar(): Promise<void> {
  await SecureStore.deleteItemAsync(LAST_SYNC_KEY);
}
