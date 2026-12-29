import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushUser } from "@/lib/push/auth";
import { deliverPush } from "@/lib/push/deliver";

/** "Send a test": one push to the user's own devices, at most once a minute. */
export async function POST(request: NextRequest) {
  const who = await pushUser(request);
  if ("error" in who) return NextResponse.json({ error: who.error }, { status: who.status });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  const minute = new Date().toISOString().slice(0, 16);
  const outcome = await deliverPush(admin, {
    userId: who.userId,
    kind: "test",
    title: "Notifications are on",
    body: "Your reminders and daily next step will arrive here.",
    path: "/notifications",
    dedupeKey: `push:test:${minute}`,
  });
  switch (outcome.status) {
    case "sent":
      return NextResponse.json({ sent: true, devices: outcome.devices });
    case "duplicate":
      return NextResponse.json({ error: "A test was just sent. Try again in a minute." }, { status: 429 });
    case "skipped":
      return NextResponse.json({ error: outcome.reason }, { status: 409 });
    default:
      return NextResponse.json({ error: "The test couldn't be delivered. Try turning notifications off and on again." }, { status: 502 });
  }
}
