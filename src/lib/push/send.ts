import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { expoAccessToken, webPushConfig } from "@/lib/env";

/**
 * The two free push transports:
 *   - Expo's push service for the iOS / Android app (it forwards to APNs / FCM)
 *   - Web Push (VAPID) for browsers and the installed web app
 * Each returns per-device results so dead devices can be removed.
 */
export interface PushDevice {
  id: string;
  kind: "expo" | "web";
  token: string;
  p256dh: string | null;
  auth_secret: string | null;
}

export interface PushPayload {
  title: string;
  body: string;
  path: string;
}

/** gone = the device uninstalled or unsubscribed: delete it. */
export type DeviceResult = { id: string; ok: true } | { id: string; ok: false; gone: boolean; error: string };

const EXPO_URL = "https://exp.host/--/api/v2/push/send";

export async function sendExpo(devices: PushDevice[], p: PushPayload, fetcher: typeof fetch = fetch): Promise<DeviceResult[]> {
  if (!devices.length) return [];
  const token = expoAccessToken();
  const messages = devices.map((d) => ({
    to: d.token,
    title: p.title,
    body: p.body,
    data: { path: p.path },
    sound: "default",
    channelId: "reminders",
    priority: "high",
  }));
  try {
    const res = await fetcher(EXPO_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => null)) as { data?: { status: "ok" | "error"; message?: string; details?: { error?: string } }[] } | null;
    if (!res.ok || !Array.isArray(json?.data)) {
      return devices.map((d) => ({ id: d.id, ok: false, gone: false, error: `Expo push ${res.status}` }));
    }
    return devices.map((d, i) => {
      const t = json.data![i];
      if (t?.status === "ok") return { id: d.id, ok: true };
      return { id: d.id, ok: false, gone: t?.details?.error === "DeviceNotRegistered", error: (t?.details?.error ?? t?.message ?? "Expo push error").slice(0, 300) };
    });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Expo push failed";
    return devices.map((d) => ({ id: d.id, ok: false, gone: false, error }));
  }
}

export async function sendWeb(devices: PushDevice[], p: PushPayload): Promise<DeviceResult[]> {
  const cfg = webPushConfig();
  return Promise.all(
    devices.map(async (d): Promise<DeviceResult> => {
      if (!cfg) return { id: d.id, ok: false, gone: false, error: "Web Push keys are not configured" };
      try {
        await sendNotification(
          { endpoint: d.token, keys: { p256dh: d.p256dh ?? "", auth: d.auth_secret ?? "" } },
          JSON.stringify(p),
          { vapidDetails: cfg, TTL: 60 * 60 * 6, urgency: "normal", timeout: 10_000 },
        );
        return { id: d.id, ok: true };
      } catch (err) {
        const status = err instanceof WebPushError ? err.statusCode : 0;
        return { id: d.id, ok: false, gone: status === 404 || status === 410, error: (err instanceof Error ? err.message : "Web push failed").slice(0, 300) };
      }
    }),
  );
}
