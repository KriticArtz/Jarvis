import "server-only";
import type { DB } from "@/lib/data/db";
import { stripeApiBaseUrl, stripeConfig, type StripeConfig } from "@/lib/env";
import { logError, logInfo, logWarn } from "@/lib/observability/log";
import { stripeSubscriptionRow, type StripeSubscription } from "./stripe-map";
import { withinMoneyBack, type BillingInterval } from "./plans";

/*
 * Stripe for web payments, through its REST API (no SDK). Checkout and the
 * customer portal are Stripe-hosted pages: card details never touch our
 * servers. Subscriptions are recorded only from verified webhooks.
 */

type Params = Record<string, string | number | boolean | undefined>;

export class StripeError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "StripeError";
  }
}

async function stripe<T>(cfg: StripeConfig, method: "GET" | "POST" | "DELETE", path: string, params: Params = {}, idempotencyKey?: string): Promise<T> {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.append(k, String(v));
  const query = method === "GET" && [...body].length ? `?${body}` : "";
  const res = await fetch(`${stripeApiBaseUrl()}/v1/${path}${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${cfg.secretKey}`,
      ...(method === "GET" ? {} : { "Content-Type": "application/x-www-form-urlencoded" }),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: method === "GET" ? undefined : body,
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: string } };
  if (!res.ok) throw new StripeError(data.error?.message ?? `Stripe ${res.status}`, res.status, data.error?.code);
  return data;
}

/** The person's Stripe customer id, from an earlier purchase. */
async function existingCustomer(admin: DB, userId: string): Promise<string | null> {
  const { data } = await admin.from("subscriptions").select("provider_customer_id").eq("user_id", userId).eq("source", "stripe").not("provider_customer_id", "is", null).order("created_at", { ascending: false }).limit(1);
  return (data?.[0]?.provider_customer_id as string | undefined) ?? null;
}

/** A Stripe Checkout page for Pro. Returns its URL. */
export async function createCheckout(admin: DB, input: { userId: string; email: string | null; interval: BillingInterval; origin: string }): Promise<string> {
  const cfg = stripeConfig();
  if (!cfg) throw new StripeError("Stripe is not configured", 503);
  const customer = await existingCustomer(admin, input.userId);
  const session = await stripe<{ url: string }>(cfg, "POST", "checkout/sessions", {
    mode: "subscription",
    "line_items[0][price]": cfg.prices[input.interval],
    "line_items[0][quantity]": 1,
    client_reference_id: input.userId,
    "metadata[user_id]": input.userId,
    "subscription_data[metadata][user_id]": input.userId,
    ...(customer ? { customer } : input.email ? { customer_email: input.email } : {}),
    allow_promotion_codes: false,
    success_url: `${input.origin}/billing?checkout=done`,
    cancel_url: `${input.origin}/upgrade?checkout=cancelled`,
  });
  return session.url;
}

/** Stripe's customer portal: change plan, update card, cancel, invoices. */
export async function createPortal(customerId: string, returnUrl: string): Promise<string> {
  const cfg = stripeConfig();
  if (!cfg) throw new StripeError("Stripe is not configured", 503);
  const session = await stripe<{ url: string }>(cfg, "POST", "billing_portal/sessions", { customer: customerId, return_url: returnUrl });
  return session.url;
}

async function userIdFor(admin: DB, sub: StripeSubscription): Promise<string | null> {
  const fromMeta = sub.metadata?.user_id;
  if (fromMeta && /^[0-9a-f-]{36}$/i.test(fromMeta)) return fromMeta;
  const row = stripeSubscriptionRow(sub);
  const { data } = await admin.from("subscriptions").select("user_id").eq("source", "stripe").eq("provider_customer_id", row.provider_customer_id).limit(1);
  return (data?.[0]?.user_id as string | undefined) ?? null;
}

async function saveSubscription(admin: DB, sub: StripeSubscription): Promise<void> {
  const userId = await userIdFor(admin, sub);
  if (!userId) {
    logWarn("billing", "stripe subscription without a known user", { subscription: sub.id });
    return;
  }
  const row = stripeSubscriptionRow(sub);
  // A refunded subscription stays refunded, whatever Stripe says afterwards.
  const { data: existing } = await admin.from("subscriptions").select("refunded_at").eq("source", "stripe").eq("provider_subscription_id", sub.id).maybeSingle();
  const { error } = await admin
    .from("subscriptions")
    .upsert({ user_id: userId, ...row, ...(existing?.refunded_at ? { status: "refunded" } : {}) }, { onConflict: "source,provider_subscription_id" });
  if (error) throw new Error(`could not save subscription: ${error.message}`);
}

interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

/** Apply one verified webhook event. Throws on a failure Stripe should retry. */
export async function handleStripeEvent(admin: DB, event: StripeEvent): Promise<void> {
  const cfg = stripeConfig();
  const obj = event.data.object;
  switch (event.type) {
    case "checkout.session.completed": {
      // The subscription events normally arrive too; fetching it here makes the first purchase show at once.
      const subId = typeof obj.subscription === "string" ? obj.subscription : null;
      if (!cfg || !subId) return;
      const sub = await stripe<StripeSubscription>(cfg, "GET", `subscriptions/${subId}`);
      if (!sub.metadata?.user_id && typeof obj.client_reference_id === "string") sub.metadata = { ...sub.metadata, user_id: obj.client_reference_id };
      await saveSubscription(admin, sub);
      return;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      await saveSubscription(admin, obj as unknown as StripeSubscription);
      return;
    default:
      return;
  }
}

export type RefundOutcome = { ok: true } | { ok: false; reason: "not_eligible" | "already_used" | "failed" };

/**
 * The 30-day money-back guarantee for web purchases: refund every payment of
 * the current subscription and end it now. Once per person.
 */
export async function refundWithinGuarantee(admin: DB, userId: string): Promise<RefundOutcome> {
  const cfg = stripeConfig();
  if (!cfg) return { ok: false, reason: "failed" };
  const { data: subs } = await admin.from("subscriptions").select("id, status, started_at, refunded_at, provider_customer_id, provider_subscription_id").eq("user_id", userId).eq("source", "stripe");
  const rows = (subs ?? []) as { id: string; status: string; started_at: string | null; refunded_at: string | null; provider_customer_id: string | null; provider_subscription_id: string }[];
  if (rows.some((r) => r.refunded_at)) return { ok: false, reason: "already_used" };
  // Only the first subscription ever counts: a later one isn't "within 30 days of buying".
  const first = [...rows].sort((a, b) => (a.started_at ?? "").localeCompare(b.started_at ?? ""))[0];
  if (!first || !first.provider_customer_id || first.status === "canceled" || !withinMoneyBack(first.started_at)) return { ok: false, reason: "not_eligible" };
  try {
    const since = Math.floor(Date.parse(first.started_at as string) / 1000) - 3600;
    const charges = await stripe<{ data: { id: string; paid: boolean; refunded: boolean; amount_refunded: number; amount: number }[] }>(cfg, "GET", "charges", {
      customer: first.provider_customer_id,
      "created[gte]": since,
      limit: 20,
    });
    for (const c of charges.data.filter((c) => c.paid && !c.refunded && c.amount_refunded < c.amount)) {
      await stripe(cfg, "POST", "refunds", { charge: c.id, reason: "requested_by_customer", "metadata[user_id]": userId }, `refund-${c.id}`);
    }
    await stripe(cfg, "DELETE", `subscriptions/${first.provider_subscription_id}`);
    await admin.from("subscriptions").update({ status: "refunded", refunded_at: new Date().toISOString(), cancel_at_period_end: false }).eq("id", first.id);
    logInfo("billing", "money-back refund issued", { userId });
    return { ok: true };
  } catch (err) {
    logError("billing", "refund failed", { userId, message: (err as Error).message });
    return { ok: false, reason: "failed" };
  }
}

/** On account deletion: end any Stripe subscription immediately so it never bills again. */
export async function cancelStripeForDeletion(admin: DB, userId: string): Promise<void> {
  const cfg = stripeConfig();
  if (!cfg) return;
  const { data } = await admin.from("subscriptions").select("provider_subscription_id, status").eq("user_id", userId).eq("source", "stripe");
  for (const s of (data ?? []) as { provider_subscription_id: string; status: string }[]) {
    if (s.status === "canceled" || s.status === "refunded" || s.status === "expired") continue;
    try {
      await stripe(cfg, "DELETE", `subscriptions/${s.provider_subscription_id}`);
    } catch (err) {
      if ((err as StripeError).status !== 404) throw err;
    }
  }
}
