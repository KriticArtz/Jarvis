import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateNativeRequest } from "@/lib/integrations/native-auth";
import { connectAppleCalendar } from "@/lib/integrations/apple-calendar/store";

/** The iPhone app calls this after the user allows calendar access. Body: {}. */
export async function POST(request: NextRequest) {
  const auth = await authenticateNativeRequest(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  const res = await connectAppleCalendar(admin, auth.userId);
  return res.ok ? NextResponse.json({ connected: true }) : NextResponse.json({ error: "Could not connect" }, { status: 500 });
}
