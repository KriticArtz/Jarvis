import { z } from "zod";

/** What a device sends to turn push on. Validated before anything is stored. */
export const EXPO_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;

const label = z.string().trim().max(80).optional();

export const registerDeviceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("expo"), token: z.string().regex(EXPO_TOKEN), platform: z.enum(["ios", "android"]), label }).strict(),
  z
    .object({
      kind: z.literal("web"),
      endpoint: z
        .string()
        .url()
        .max(1000)
        .refine((u) => u.startsWith("https://"), "Push endpoints must use HTTPS"),
      keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }).strict(),
      label,
    })
    .strict(),
]);

export type RegisterDevice = z.infer<typeof registerDeviceSchema>;

export const unregisterDeviceSchema = z.object({ token: z.string().min(10).max(1000) }).strict();

export interface DeviceRow {
  user_id: string;
  kind: "expo" | "web";
  token: string;
  p256dh: string | null;
  auth_secret: string | null;
  platform: "ios" | "android" | "web";
  label: string | null;
  failures: number;
  last_error: null;
  last_seen_at: string;
}

/** The row stored for a registration (user id comes only from the verified session). */
export function deviceRow(userId: string, d: RegisterDevice): DeviceRow {
  const now = new Date().toISOString();
  return d.kind === "expo"
    ? { user_id: userId, kind: "expo", token: d.token, p256dh: null, auth_secret: null, platform: d.platform, label: d.label ?? null, failures: 0, last_error: null, last_seen_at: now }
    : { user_id: userId, kind: "web", token: d.endpoint, p256dh: d.keys.p256dh, auth_secret: d.keys.auth, platform: "web", label: d.label ?? null, failures: 0, last_error: null, last_seen_at: now };
}
