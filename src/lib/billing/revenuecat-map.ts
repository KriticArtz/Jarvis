/**
 * RevenueCat webhook events to our subscription rows (pure, unit-tested).
 * The phone app identifies purchases with the person's account id
 * (Purchases.logIn(userId)), so app_user_id is our user id.
 * Docs: https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
 */
import type { BillingInterval, SubscriptionStatus } from "./plans";

export interface RevenueCatEvent {
  id: string;
  type: string;
  app_user_id?: string | null;
  original_app_user_id?: string | null;
  aliases?: string[] | null;
  entitlement_ids?: string[] | null;
  product_id?: string | null;
  store?: string | null;
  environment?: string | null;
  purchased_at_ms?: number | null;
  expiration_at_ms?: number | null;
  original_transaction_id?: string | null;
  transaction_id?: string | null;
  cancel_reason?: string | null;
  transferred_from?: string[] | null;
  transferred_to?: string[] | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Candidate account ids for an event (RevenueCat anonymous ids are skipped). */
export function candidateUserIds(e: RevenueCatEvent): string[] {
  const ids = [e.app_user_id, e.original_app_user_id, ...(e.aliases ?? [])].filter((x): x is string => typeof x === "string" && UUID.test(x));
  return [...new Set(ids.map((x) => x.toLowerCase()))];
}

export function storeSource(store: string | null | undefined): "app_store" | "play_store" | null {
  if (store === "APP_STORE" || store === "MAC_APP_STORE") return "app_store";
  if (store === "PLAY_STORE") return "play_store";
  return null;
}

export function intervalFromProduct(productId: string | null | undefined): BillingInterval | null {
  if (!productId) return null;
  if (/year|annual|12m|p1y/i.test(productId)) return "year";
  if (/month|1m|p1m/i.test(productId)) return "month";
  return null;
}

export interface RowChange {
  status?: SubscriptionStatus;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
  refunded_at?: string | null;
  started_at?: string | null;
}

/** What an event changes; null when the event doesn't concern Pro. */
export function changeFor(e: RevenueCatEvent, entitlement: string, now = new Date()): RowChange | null {
  const ents = e.entitlement_ids;
  if (Array.isArray(ents) && !ents.includes(entitlement)) return null;
  const end = typeof e.expiration_at_ms === "number" ? new Date(e.expiration_at_ms).toISOString() : null;
  switch (e.type) {
    case "INITIAL_PURCHASE":
      return { status: "active", current_period_end: end, cancel_at_period_end: false, started_at: e.purchased_at_ms ? new Date(e.purchased_at_ms).toISOString() : now.toISOString() };
    case "RENEWAL":
    case "UNCANCELLATION":
    case "PRODUCT_CHANGE":
    case "SUBSCRIPTION_EXTENDED":
    case "TEMPORARY_ENTITLEMENT_GRANT":
    case "REFUND_REVERSED":
      return { status: "active", current_period_end: end, cancel_at_period_end: false, ...(e.type === "REFUND_REVERSED" ? { refunded_at: null } : {}) };
    case "CANCELLATION":
      // CUSTOMER_SUPPORT is a refund by Apple or Google: Pro ends now.
      return e.cancel_reason === "CUSTOMER_SUPPORT" ? { status: "refunded", refunded_at: now.toISOString(), cancel_at_period_end: false } : { cancel_at_period_end: true, ...(end ? { current_period_end: end } : {}) };
    case "SUBSCRIPTION_PAUSED":
      return { cancel_at_period_end: true };
    case "BILLING_ISSUE":
      return { status: "past_due" };
    case "EXPIRATION":
      return { status: "expired", cancel_at_period_end: false };
    default:
      return null;
  }
}
