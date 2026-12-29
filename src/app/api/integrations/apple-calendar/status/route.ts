import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateNativeRequest } from "@/lib/integrations/native-auth";
import { appleCalendarStatus } from "@/lib/integrations/apple-calendar/store";

/** Whether Apple Calendar is connected, for the iPhone app. */
export async function GET(request: NextRequest) {
  const auth = await authenticateNativeRequest(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  const status = await appleCalendarStatus(admin, auth.userId);
  return status ? NextResponse.json(status) : NextResponse.json({ error: "Could not load" }, { status: 500 });
}
