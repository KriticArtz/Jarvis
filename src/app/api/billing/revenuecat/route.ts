import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { revenueCatConfig } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleRevenueCatEvent } from "@/lib/billing/revenuecat";
import type { RevenueCatEvent } from "@/lib/billing/revenuecat-map";
import { onceForEvent } from "@/lib/billing/events";
import { logError } from "@/lib/observability/log";

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * RevenueCat webhook for App Store and Google Play subscriptions
 * (RevenueCat → Integrations → Webhooks, URL https://<domain>/api/billing/revenuecat,
 * Authorization header = REVENUECAT_WEBHOOK_AUTH).
 */
export async function POST(request: NextRequest) {
  const cfg = revenueCatConfig();
  const admin = createAdminClient();
  if (!cfg || !admin) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const auth = request.headers.get("authorization") ?? "";
  if (!sameSecret(auth, cfg.webhookAuth) && !sameSecret(auth, `Bearer ${cfg.webhookAuth}`)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { event?: RevenueCatEvent } | null;
  const event = body?.event;
  if (!event || typeof event.id !== "string" || typeof event.type !== "string") return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  try {
    const result = await onceForEvent(admin, "revenuecat", event.id, event.type, () => handleRevenueCatEvent(admin, event, cfg.entitlement));
    return NextResponse.json({ received: true, result });
  } catch (err) {
    logError("billing", "revenuecat webhook failed", { type: event.type, message: (err as Error).message });
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
