import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cronSecret, pushMode } from "@/lib/env";
import { aiGate, checkInGate } from "@/lib/billing/gate";
import { runPushDispatch, type PushGates } from "@/lib/push/dispatch";
import { createAdminClient } from "@/lib/supabase/admin";
import { errorInfo, logError } from "@/lib/observability/log";

export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = cronSecret();
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Push dispatcher: reminders, today's next step, task nudges and the evening
 * check-in, to every device with push on. Meant to run every 15 minutes with
 * `Authorization: Bearer $CRON_SECRET` (Vercel Cron on Pro, or Supabase
 * pg_cron + pg_net: see docs/push-notifications.md).
 *
 * Plan limits: check-ins count against the daily check-in allowance (Free 2,
 * Pro 6, shared with email), and AI-written copy obeys the AI budget, falling
 * back to the template. Reminders the person set are always delivered.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (pushMode() === "disabled") return NextResponse.json({ skipped: "PUSH_MODE=disabled" });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY not configured" }, { status: 503 });
  const gates: PushGates = {
    checkIn: async (id) => (await checkInGate(admin, id)).ok,
    ai: async (id) => (await aiGate(admin, id, "background")).ok,
  };
  try {
    return NextResponse.json(await runPushDispatch(admin, new Date(), 15, gates));
  } catch (err) {
    logError("cron", "push dispatch failed", errorInfo(err));
    return NextResponse.json({ error: "Push dispatch failed" }, { status: 500 });
  }
}
