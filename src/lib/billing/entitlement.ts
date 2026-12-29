import "server-only";
import type { DB } from "@/lib/data/db";
import { createAdminClient } from "@/lib/supabase/admin";
import { plansEnforced } from "@/lib/env";
import { logWarn } from "@/lib/observability/log";
import { sessionKind, type SessionKind } from "@/lib/session-kind";
import { activeSubscription, type SubscriptionRow, type Tier } from "./plans";

export interface Entitlement {
  /** What limits apply. Before launch (PLANS_ENFORCED off) a Free account gets Pro's limits. */
  tier: Tier;
  /** The plan the person actually has. */
  plan: Tier;
  /** True while everyone gets every feature (before launch). */
  earlyAccess: boolean;
  /** The subscription granting Pro, if any. */
  subscription: (SubscriptionRow & { id: string; provider_customer_id: string | null; provider_subscription_id: string }) | null;
  /** All of the person's subscriptions, newest first (billing page history). */
  history: (SubscriptionRow & { id: string; provider_customer_id: string | null })[];
}

const COLUMNS = "id, source, status, interval, current_period_end, cancel_at_period_end, started_at, refunded_at, provider_customer_id, provider_subscription_id";

/** Demo, guest or a real account, looked up when the caller doesn't know (webhooks, cron). */
async function kindOf(userId: string): Promise<SessionKind> {
  const admin = createAdminClient();
  if (!admin) return "user";
  const { data } = await admin.auth.admin.getUserById(userId);
  const u = data?.user;
  return u ? sessionKind({ is_anonymous: u.is_anonymous, user_metadata: u.user_metadata }) : "user";
}

/**
 * The person's plan. Reads with the service role (falls back to the given
 * client, where Row Level Security shows people their own rows). A failed
 * read counts as Free: never grant Pro by mistake, never break the app.
 */
export async function getEntitlement(db: DB, userId: string, kind?: SessionKind): Promise<Entitlement> {
  const k = kind ?? (await kindOf(userId));
  if (k === "demo") return { tier: "demo", plan: "demo", earlyAccess: false, subscription: null, history: [] };
  const earlyAccess = !plansEnforced();
  const free = (history: Entitlement["history"]): Entitlement => ({ tier: earlyAccess ? "pro" : "free", plan: "free", earlyAccess, subscription: null, history });
  const reader = createAdminClient() ?? db;
  const { data, error } = await reader.from("subscriptions").select(COLUMNS).eq("user_id", userId).order("created_at", { ascending: false });
  if (error) {
    // Before the migration runs, the table doesn't exist: everyone is Free.
    if (error.code !== "42P01" && error.code !== "PGRST205") logWarn("billing", "could not read subscriptions", { code: error.code });
    return free([]);
  }
  const rows = (data ?? []) as Entitlement["history"];
  const sub = activeSubscription(rows) as Entitlement["subscription"];
  return sub ? { tier: "pro", plan: "pro", earlyAccess, subscription: sub, history: rows } : free(rows);
}

export async function getTier(db: DB, userId: string, kind?: SessionKind): Promise<Tier> {
  return (await getEntitlement(db, userId, kind)).tier;
}
