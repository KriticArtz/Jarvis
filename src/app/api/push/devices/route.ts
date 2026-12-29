import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJson } from "@/lib/integrations/native-auth";
import { pushUser } from "@/lib/push/auth";
import { deviceRow, registerDeviceSchema, unregisterDeviceSchema } from "@/lib/push/devices";
import { errorInfo, logError } from "@/lib/observability/log";

/** Each account keeps at most this many devices; the least recently seen go first. */
const MAX_DEVICES = 10;

/**
 * POST: turn push on for this device (phone app: Expo token; browser: Web
 * Push subscription). DELETE { token }: turn it off.
 */
export async function POST(request: NextRequest) {
  const who = await pushUser(request);
  if ("error" in who) return NextResponse.json({ error: who.error }, { status: who.status });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  const json = await readJson(request, 4096);
  if (!json.ok) return NextResponse.json({ error: "Bad request" }, { status: json.status });
  const parsed = registerDeviceSchema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid device" }, { status: 400 });

  try {
    const { error } = await admin.from("push_devices").upsert(deviceRow(who.userId, parsed.data), { onConflict: "token" });
    if (error) throw new Error(error.message);
    const { data: mine } = await admin.from("push_devices").select("id").eq("user_id", who.userId).order("last_seen_at", { ascending: false });
    const extra = (mine ?? []).slice(MAX_DEVICES).map((d) => d.id as string);
    if (extra.length) await admin.from("push_devices").delete().in("id", extra);
    return NextResponse.json({ registered: true });
  } catch (err) {
    logError("push", "register failed", errorInfo(err));
    return NextResponse.json({ error: "Could not turn on notifications" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const who = await pushUser(request);
  if ("error" in who) return NextResponse.json({ error: who.error }, { status: who.status });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  const json = await readJson(request, 2048);
  if (!json.ok) return NextResponse.json({ error: "Bad request" }, { status: json.status });
  const parsed = unregisterDeviceSchema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  const { error } = await admin.from("push_devices").delete().eq("user_id", who.userId).eq("token", parsed.data.token);
  if (error) return NextResponse.json({ error: "Could not turn off notifications" }, { status: 500 });
  return NextResponse.json({ unregistered: true });
}
