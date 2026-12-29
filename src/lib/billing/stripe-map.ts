/**
 * Stripe objects to our subscription rows (pure, unit-tested). Tolerant of
 * API versions: since 2025-03-31 the billing period lives on the
 * subscription item instead of the subscription.
 */
import type { BillingInterval, SubscriptionStatus } from "./plans";

export interface StripeSubscription {
  id: string;
  customer: string | { id: string };
  status: string;
  metadata?: Record<string, string> | null;
  cancel_at_period_end?: boolean;
  cancel_at?: number | null;
  start_date?: number;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number; price?: { id?: string; recurring?: { interval?: string } | null } }[] };
}

export function mapStripeStatus(status: string): SubscriptionStatus {
  switch (status) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
      return "canceled";
    case "paused":
      return "expired";
    default:
      return "incomplete";
  }
}

export function stripeSubscriptionRow(sub: StripeSubscription) {
  const item = sub.items?.data?.[0];
  const periodEnd = sub.current_period_end ?? item?.current_period_end ?? null;
  const interval = item?.price?.recurring?.interval;
  return {
    source: "stripe" as const,
    status: mapStripeStatus(sub.status),
    interval: (interval === "year" || interval === "month" ? interval : null) as BillingInterval | null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: Boolean(sub.cancel_at_period_end || sub.cancel_at),
    provider_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    provider_subscription_id: sub.id,
    product_id: item?.price?.id ?? null,
    started_at: sub.start_date ? new Date(sub.start_date * 1000).toISOString() : null,
  };
}
