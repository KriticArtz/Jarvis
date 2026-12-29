/**
 * Free and Pro: what each plan includes and its limits. Pure data and
 * functions, safe to import anywhere (client or server).
 *
 * The rule (launch blueprint, 2026-12-28): Free is everything you do
 * yourself, Pro is everything Arovenna does for you that costs money per use
 * (AI, texts, email check-ins, bank links). Prices set by Derick on
 * 2026-12-28: $14.99 a month or $119.99 a year, no free trial, a 30-day
 * money-back guarantee.
 */

export type PlanId = "free" | "pro";
/** demo = the public interactive demo (sample data, its own caps). */
export type Tier = PlanId | "demo";
export type BillingInterval = "month" | "year";

export const PRICES = {
  month: { usd: 14.99, label: "$14.99", per: "month" },
  year: { usd: 119.99, label: "$119.99", per: "year", perMonthLabel: "$10" },
} as const;

/** Days after the first payment in which a web or Google Play purchase is refunded in full on request. */
export const MONEY_BACK_DAYS = 30;

export interface PlanLimits {
  /** Advisor messages (app, text and email replies together) per local day. */
  advisorPerDay: number;
  /** Advisor messages per calendar month. */
  advisorPerMonth: number;
  /** AI-written daily plans, the daily insight and the weekly review. Off = the built-in templates write them. */
  aiPlanning: boolean;
  /** AI drafts in The Ascent (first plan), ever. Pro uses the hourly cap only. */
  onboardingAIDrafts: number;
  /** Texts Arovenna sends (check-ins, reminders, replies) per calendar month. */
  textsPerMonth: number;
  /** Email check-ins and advisor email replies. */
  emailCheckIns: boolean;
  /** Linked banks (Plaid). Manual money tracking is always free. */
  banks: number;
  /**
   * Hard ceiling on one person's estimated AI spend per calendar month (USD).
   * Past it, templates take over until the month ends. Normal use is far
   * below; this only stops runaway cost.
   */
  aiCostCapUsd: number;
}

export const PLAN_LIMITS: Record<Tier, PlanLimits> = {
  free: {
    advisorPerDay: 3,
    advisorPerMonth: 90,
    aiPlanning: false,
    onboardingAIDrafts: 3,
    textsPerMonth: 0,
    emailCheckIns: false,
    banks: 0,
    aiCostCapUsd: 0.25,
  },
  pro: {
    advisorPerDay: 50,
    advisorPerMonth: 1500,
    aiPlanning: true,
    onboardingAIDrafts: Number.POSITIVE_INFINITY,
    textsPerMonth: 60,
    emailCheckIns: true,
    banks: 3,
    aiCostCapUsd: 6,
  },
  // The demo shows the whole product; its total message cap lives in DEMO_LIMITS.
  demo: {
    advisorPerDay: 40,
    advisorPerMonth: 40,
    aiPlanning: true,
    onboardingAIDrafts: 3,
    textsPerMonth: 0,
    emailCheckIns: false,
    banks: 0,
    aiCostCapUsd: 0.5,
  },
};

/** Monthly AI spend (USD) at which the owner is alerted about one person. */
export const USAGE_ALERT_USD = 3;

/** What each plan lists, for the upgrade screen and billing page. */
export const PLAN_FEATURES: Record<PlanId, string[]> = {
  free: [
    "Goals, plans and your mountain",
    "A daily next step and in-app check-ins",
    "Health tracking and manual money tracking",
    "The advisor, 3 messages a day",
  ],
  pro: [
    "Everything in Free",
    "The advisor, up to 50 messages a day",
    "AI daily plans, insights and weekly reviews",
    "Text and email check-ins",
    "Link up to 3 banks",
  ],
};

/** Subscription states that grant Pro. past_due keeps Pro while the store retries the payment. */
export const ACTIVE_STATUSES = ["active", "past_due"] as const;
export type SubscriptionStatus = "active" | "past_due" | "canceled" | "expired" | "refunded" | "incomplete";
export type SubscriptionSource = "stripe" | "app_store" | "play_store" | "manual";

export interface SubscriptionRow {
  source: SubscriptionSource;
  status: SubscriptionStatus;
  interval: BillingInterval | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  started_at: string | null;
  refunded_at: string | null;
}

/** Grace after the period end, for store renewals that land a little late. */
const GRACE_MS = 6 * 60 * 60 * 1000;

export function grantsPro(sub: Pick<SubscriptionRow, "status" | "current_period_end">, now = new Date()): boolean {
  if (!(ACTIVE_STATUSES as readonly string[]).includes(sub.status)) return false;
  if (!sub.current_period_end) return true;
  return Date.parse(sub.current_period_end) + GRACE_MS > now.getTime();
}

/** The subscription that currently grants Pro, preferring the one that runs longest. */
export function activeSubscription<T extends Pick<SubscriptionRow, "status" | "current_period_end">>(subs: T[], now = new Date()): T | null {
  const live = subs.filter((s) => grantsPro(s, now));
  live.sort((a, b) => (Date.parse(b.current_period_end ?? "9999-12-31") || 0) - (Date.parse(a.current_period_end ?? "9999-12-31") || 0));
  return live[0] ?? null;
}

/** Whether a web purchase still falls inside the money-back window. */
export function withinMoneyBack(startedAt: string | null, now = new Date()): boolean {
  if (!startedAt) return false;
  return now.getTime() - Date.parse(startedAt) <= MONEY_BACK_DAYS * 86_400_000;
}
