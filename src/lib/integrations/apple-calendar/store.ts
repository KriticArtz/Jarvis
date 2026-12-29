import type { DB } from "@/lib/data/db";
import { APPLE_CALENDAR_PROVIDER, toEventRow, type AppleCalendarSyncInput } from "./schema";

/**
 * Apple Calendar connection and events. Writes use the service-role client
 * and a user id taken from a verified token (never from the payload).
 */

export async function connectAppleCalendar(admin: DB, userId: string): Promise<{ ok: boolean }> {
  const { error } = await admin
    .from("integration_connections")
    .upsert({ user_id: userId, provider: APPLE_CALENDAR_PROVIDER, kind: "calendar", status: "connected", last_error: null }, { onConflict: "user_id,provider" });
  return { ok: !error };
}

/** Deletes the connection and, by cascade, every stored Apple Calendar event. */
export async function disconnectAppleCalendar(admin: DB, userId: string): Promise<{ ok: boolean }> {
  const { error } = await admin.from("integration_connections").delete().eq("user_id", userId).eq("provider", APPLE_CALENDAR_PROVIDER);
  return { ok: !error };
}

export async function appleCalendarStatus(db: DB, userId: string): Promise<{ connected: boolean; lastSyncedAt: string | null } | null> {
  const { data, error } = await db
    .from("integration_connections")
    .select("status, last_synced_at")
    .eq("user_id", userId)
    .eq("provider", APPLE_CALENDAR_PROVIDER)
    .maybeSingle();
  if (error) return null;
  return { connected: data?.status === "connected", lastSyncedAt: (data?.last_synced_at as string | null | undefined) ?? null };
}

export type AppleSyncOutcome = { ok: true; saved: number; removed: number } | { ok: false; reason: "not_connected" | "error" };

/**
 * Replace the user's Apple events inside [from, to) with the batch: upsert
 * every event (keyed by calendar + occurrence id) and delete Apple events in
 * that window the phone no longer reports. Idempotent.
 */
export async function ingestAppleCalendar(admin: DB, userId: string, input: AppleCalendarSyncInput, now = new Date()): Promise<AppleSyncOutcome> {
  const { data: conn } = await admin
    .from("integration_connections")
    .select("id, status")
    .eq("user_id", userId)
    .eq("provider", APPLE_CALENDAR_PROVIDER)
    .maybeSingle();
  if (!conn || conn.status !== "connected") return { ok: false, reason: "not_connected" };

  const from = new Date(input.from).toISOString();
  const to = new Date(input.to).toISOString();
  // The same occurrence sent twice in one batch would make the upsert fail.
  const unique = new Map(input.events.map((e) => [`${e.calendarId}\u0000${e.id}`, e]));
  const rows = [...unique.values()].map((e) => ({ ...toEventRow(e), user_id: userId, connection_id: conn.id, last_synced_at: now.toISOString() }));

  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from("calendar_events").upsert(rows.slice(i, i + 500), { onConflict: "user_id,provider,calendar_id,provider_event_id" });
    if (error) return { ok: false, reason: "error" };
  }

  // Everything in the window that this sync didn't touch is gone from the phone.
  const { data: removed, error: delError } = await admin
    .from("calendar_events")
    .delete()
    .eq("user_id", userId)
    .eq("provider", APPLE_CALENDAR_PROVIDER)
    .gte("starts_at", from)
    .lt("starts_at", to)
    .lt("last_synced_at", now.toISOString())
    .select("id");
  if (delError) return { ok: false, reason: "error" };

  await admin.from("integration_connections").update({ last_synced_at: now.toISOString(), last_error: null }).eq("id", conn.id);
  return { ok: true, saved: rows.length, removed: removed?.length ?? 0 };
}
