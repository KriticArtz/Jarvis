import { NextResponse, type NextRequest } from "next/server";
import { stripeConfig } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyStripeSignature } from "@/lib/billing/stripe-signature";
import { handleStripeEvent } from "@/lib/billing/stripe";
import { onceForEvent } from "@/lib/billing/events";
import { logError } from "@/lib/observability/log";

/**
 * Stripe webhook (Dashboard → Developers → Webhooks → endpoint
 * https://<domain>/api/billing/stripe). Events: checkout.session.completed,
 * customer.subscription.created / updated / deleted / paused / resumed.
 * Only signed requests are accepted.
 */
export async function POST(request: NextRequest) {
  const cfg = stripeConfig();
  const admin = createAdminClient();
  if (!cfg?.webhookSecret || !admin) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const payload = await request.text();
  if (!verifyStripeSignature(payload, request.headers.get("stripe-signature"), cfg.webhookSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  let event: { id: string; type: string; data: { object: Record<string, unknown> } };
  try {
    event = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  if (typeof event?.id !== "string" || typeof event.type !== "string" || !event.data?.object) return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  try {
    const result = await onceForEvent(admin, "stripe", event.id, event.type, () => handleStripeEvent(admin, event));
    return NextResponse.json({ received: true, result });
  } catch (err) {
    logError("billing", "stripe webhook failed", { type: event.type, message: (err as Error).message });
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
