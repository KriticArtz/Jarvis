import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateNativeRequest } from "@/lib/integrations/native-auth";
import { disconnectAppleCalendar } from "@/lib/integrations/apple-calendar/store";

/** Disconnect Apple Calendar from the iPhone app. Deletes every stored Apple event. */
export async function POST(request: NextRequest) {
  const auth = await authenticateNativeRequest(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  const res = await disconnectAppleCalendar(admin, auth.userId);
  return res.ok ? NextResponse.json({ disconnected: true }) : NextResponse.json({ error: "Could not disconnect" }, { status: 500 });
}
