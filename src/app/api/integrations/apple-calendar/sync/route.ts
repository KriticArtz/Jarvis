import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateNativeRequest, readJson } from "@/lib/integrations/native-auth";
import { appleCalendarSyncSchema, MAX_SYNC_BYTES } from "@/lib/integrations/apple-calendar/schema";
import { ingestAppleCalendar } from "@/lib/integrations/apple-calendar/store";

export const maxDuration = 30;

/**
 * The iPhone app sends one window of Apple Calendar events (see
 * docs/integrations.md). The batch is the full truth for that window.
 */
export async function POST(request: NextRequest) {
  const auth = await authenticateNativeRequest(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  const json = await readJson(request, MAX_SYNC_BYTES);
  if (!json.ok) return NextResponse.json({ error: json.status === 413 ? "Payload too large" : "Bad request" }, { status: json.status });
  const parsed = appleCalendarSyncSchema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload", issues: parsed.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
  }
  const res = await ingestAppleCalendar(admin, auth.userId, parsed.data);
  if (!res.ok) return NextResponse.json({ error: res.reason === "not_connected" ? "Connect Apple Calendar first" : "Could not save" }, { status: res.reason === "not_connected" ? 409 : 500 });
  return NextResponse.json(res);
}
