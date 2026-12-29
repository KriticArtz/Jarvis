import "server-only";
import type { DB } from "@/lib/data/db";
import { pushMode, webPushConfig } from "@/lib/env";
import { errorInfo, logError } from "@/lib/observability/log";
import type { NotificationKind } from "@/lib/types/domain";
import { sendExpo, sendWeb, type DeviceResult, type PushDevice } from "./send";

export interface PushInput {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  path: string;
  dedupeKey: string | null;
  relatedTaskId?: string | null;
}

export type PushOutcome = { status: "sent"; devices: number } | { status: "failed"; error: string } | { status: "skipped"; reason: string } | { status: "duplicate" };

const MAX_FAILURES = 5;

export async function userDevices(admin: DB, userId: string): Promise<PushDevice[]> {
  const { data } = await admin.from("push_devices").select("id, kind, token, p256dh, auth_secret").eq("user_id", userId);
  return (data ?? []) as PushDevice[];
}

/**
 * Send one push to every device the user turned push on for, and record it in
 * public.notifications (channel 'push'): one row per message, deduped by key,
 * "sent" if at least one device accepted it. Devices that are gone are
 * deleted; devices that keep failing are dropped after MAX_FAILURES.
 * `admin` must be the service-role client.
 */
export async function deliverPush(admin: DB, input: PushInput, devices?: PushDevice[]): Promise<PushOutcome> {
  if (pushMode() === "disabled") return { status: "skipped", reason: "Push is disabled on this server (PUSH_MODE=disabled)" };
  const all = devices ?? (await userDevices(admin, input.userId));
  const usable = all.filter((d) => d.kind === "expo" || webPushConfig());
  if (!usable.length) return { status: "skipped", reason: "No devices with push turned on" };

  const body = `${input.title} — ${input.body}`.slice(0, 1600);
  const { data: row, error: insertError } = await admin
    .from("notifications")
    .insert({ user_id: input.userId, channel: "push", kind: input.kind, body, status: "queued", provider: "push", dedupe_key: input.dedupeKey, related_task_id: input.relatedTaskId ?? null })
    .select("id")
    .single();
  if (insertError) {
    if (insertError.code === "23505") return { status: "duplicate" };
    throw new Error(`Could not record push: ${insertError.message}`);
  }

  const payload = { title: input.title, body: input.body, path: input.path };
  const results: DeviceResult[] = [
    ...(await sendExpo(usable.filter((d) => d.kind === "expo"), payload)),
    ...(await sendWeb(usable.filter((d) => d.kind === "web"), payload)),
  ];
  await recordDeviceResults(admin, results);

  const okCount = results.filter((r) => r.ok).length;
  const now = new Date().toISOString();
  if (okCount > 0) {
    await admin.from("notifications").update({ status: "sent", sent_at: now }).eq("id", row.id);
    return { status: "sent", devices: okCount };
  }
  const error = results.find((r): r is Extract<DeviceResult, { ok: false }> => !r.ok)?.error ?? "No device accepted the push";
  await admin.from("notifications").update({ status: "failed", error: error.slice(0, 500) }).eq("id", row.id);
  logError("push", "delivery failed", { notificationId: row.id, error });
  return { status: "failed", error };
}

async function recordDeviceResults(admin: DB, results: DeviceResult[]) {
  const now = new Date().toISOString();
  const gone = results.filter((r) => !r.ok && r.gone).map((r) => r.id);
  try {
    if (gone.length) await admin.from("push_devices").delete().in("id", gone);
    const ok = results.filter((r) => r.ok).map((r) => r.id);
    if (ok.length) await admin.from("push_devices").update({ failures: 0, last_error: null, last_seen_at: now }).in("id", ok);
    for (const r of results) {
      if (r.ok || r.gone) continue;
      const { data } = await admin.from("push_devices").select("failures").eq("id", r.id).maybeSingle();
      const failures = ((data?.failures as number | undefined) ?? 0) + 1;
      if (failures >= MAX_FAILURES) await admin.from("push_devices").delete().eq("id", r.id);
      else await admin.from("push_devices").update({ failures, last_error: r.error.slice(0, 300) }).eq("id", r.id);
    }
  } catch (err) {
    logError("push", "could not update device state", errorInfo(err));
  }
}
