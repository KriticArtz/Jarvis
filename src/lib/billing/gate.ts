import "server-only";
import type { DB } from "@/lib/data/db";
import { aiMonthlyBudgetUsd, smsMonthlyBudgetTexts } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { logWarn } from "@/lib/observability/log";
import type { SessionKind } from "@/lib/session-kind";
import { localDate, monthStart, zonedTimeToUtc } from "@/lib/time";
import { getEntitlement } from "./entitlement";
import { decideAI, decideBank, decideCheckIn, decideEmail, decideText, type AIUse, type Decision } from "./limits";
import { PLAN_LIMITS, USAGE_ALERT_USD, type Tier } from "./plans";

/*
 * Plan checks. Every feature that costs money per use asks here first:
 *   aiGate     advisor messages, AI planning, onboarding drafts, summaries
 *   textGate   any text Arovenna sends
 *   emailGate  email check-ins and advisor email replies
 *   bankGate   linking a new bank
 * Each returns the plan tier and a decision; a blocked AI use falls back to
 * the templates. Counts are read with the service role.
 */

export type GateResult = Decision & { tier: Tier };

interface Clock {
  tz: string;
  dayStart: string;
  monthStart: string;
}

async function clockFor(db: DB, userId: string): Promise<Clock> {
  const { data } = await db.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  const tz = (data?.timezone as string | undefined) || "UTC";
  const today = localDate(tz);
  return { tz, dayStart: zonedTimeToUtc(today, "00:00", tz).toISOString(), monthStart: zonedTimeToUtc(monthStart(today), "00:00", tz).toISOString() };
}

function utcMonthStart(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

/** Everyone's AI spend this month, cached briefly per server instance. */
let globalCost: { at: number; month: string; usd: number } | null = null;
async function globalAICostMonth(admin: DB): Promise<number> {
  const month = utcMonthStart();
  if (globalCost && globalCost.month === month && Date.now() - globalCost.at < 60_000) return globalCost.usd;
  const { data, error } = await admin.rpc("ai_cost_since", { since: month, uid: null });
  const usd = error ? 0 : Number(data) || 0;
  globalCost = { at: Date.now(), month, usd };
  return usd;
}

async function count(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const { count: c } = await q;
  return c ?? 0;
}

export interface Usage {
  tier: Tier;
  advisorToday: number;
  advisorMonth: number;
  textsMonth: number;
  banks: number;
  onboardingDrafts: number;
  costMonth: number;
}

/** The usage meter: what this person has used today and this month. */
export async function getUsage(db: DB, userId: string, kind?: SessionKind, tierKnown?: Tier): Promise<Usage> {
  const admin = createAdminClient() ?? db;
  const [tier, clock] = await Promise.all([tierKnown ? Promise.resolve(tierKnown) : getEntitlement(db, userId, kind).then((e) => e.tier), clockFor(admin, userId)]);
  const messages = () => admin.from("conversation_messages").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("role", "user");
  const [advisorToday, advisorMonth, textsMonth, banks, onboardingDrafts, cost] = await Promise.all([
    count(messages().gte("created_at", clock.dayStart)),
    count(messages().gte("created_at", clock.monthStart)),
    // Both ways: texts sent to the person and texts they sent (Twilio bills each).
    Promise.all([
      count(admin.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("channel", "sms").in("status", ["queued", "sent"]).gte("created_at", clock.monthStart)),
      count(admin.from("inbound_messages").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", clock.monthStart)),
    ]).then(([out, inb]) => out + inb),
    count(admin.from("financial_connections").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("provider", "plaid")),
    count(admin.from("ai_usage_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("feature", "onboarding")),
    admin.rpc("ai_cost_since", { since: clock.monthStart, uid: userId }),
  ]);
  return { tier, advisorToday, advisorMonth, textsMonth, banks, onboardingDrafts, costMonth: cost.error ? 0 : Number(cost.data) || 0 };
}

/**
 * May this person use AI for `use` right now? `pendingMessage` is true when
 * their new message is already stored (the chat route stores it first).
 */
export async function aiGate(db: DB, userId: string, use: AIUse, opts: { kind?: SessionKind; pendingMessage?: boolean } = {}): Promise<GateResult> {
  try {
    const admin = createAdminClient() ?? db;
    const [usage, globalCostMonth] = await Promise.all([getUsage(db, userId, opts.kind), globalAICostMonth(admin)]);
    const already = opts.pendingMessage ? 1 : 0;
    const decision = decideAI(usage.tier, use, {
      advisorToday: Math.max(0, usage.advisorToday - already),
      advisorMonth: Math.max(0, usage.advisorMonth - already),
      onboardingDrafts: usage.onboardingDrafts,
      costMonth: usage.costMonth,
      globalCostMonth,
      globalBudgetUsd: aiMonthlyBudgetUsd(),
    });
    return { ...decision, tier: usage.tier };
  } catch (err) {
    // Fail closed to the templates: a failed check never spends money.
    logWarn("billing", "AI plan check failed", { message: (err as Error).message });
    return { ok: false, reason: "budget", message: "The advisor is unavailable for a moment. Please try again shortly.", tier: "free" };
  }
}

/** Base texts a month for everyone before counting subscribers (early access, notices). */
export const TEXT_BUDGET_BASE = 1000;

/**
 * Everyone's monthly text ceiling. SMS_MONTHLY_BUDGET_TEXTS sets it outright;
 * otherwise it is a base plus each Pro subscriber's full allowance, so paying
 * customers are never cut off by others, while a bug that sends far beyond
 * the per-person limits still stops. Cached briefly per server instance.
 */
let budgetCache: { at: number; texts: number } | null = null;
async function textBudget(admin: DB): Promise<number> {
  const fixed = smsMonthlyBudgetTexts();
  if (fixed !== null) return fixed;
  if (budgetCache && Date.now() - budgetCache.at < 300_000) return budgetCache.texts;
  const pro = await count(
    admin.from("subscriptions").select("id", { count: "exact", head: true }).in("status", ["active", "past_due"]).or(`current_period_end.is.null,current_period_end.gt.${new Date().toISOString()}`),
  );
  const texts = TEXT_BUDGET_BASE + pro * PLAN_LIMITS.pro.textsPerMonth;
  budgetCache = { at: Date.now(), texts };
  return texts;
}

export async function textGate(db: DB, userId: string): Promise<GateResult> {
  const admin = createAdminClient() ?? db;
  const [usage, global, budget] = await Promise.all([getUsage(db, userId, "user"), admin.rpc("texts_sent_since", { since: utcMonthStart() }), textBudget(admin)]);
  const decision = decideText(usage.tier, { textsMonth: usage.textsMonth, globalTextsMonth: global.error ? 0 : Number(global.data) || 0, globalBudgetTexts: budget });
  return { ...decision, tier: usage.tier };
}

export async function emailGate(db: DB, userId: string): Promise<GateResult> {
  const tier = (await getEntitlement(db, userId, "user")).tier;
  return { ...decideEmail(tier), tier };
}

/**
 * May the advisor start another check-in today (push or email)? Free gets
 * 2 a day, Pro 6. Counts proactive emails and push notifications sent since
 * local midnight. Texts are checked by textGate instead.
 */
export async function checkInGate(db: DB, userId: string): Promise<GateResult> {
  const admin = createAdminClient() ?? db;
  const [ent, clock] = await Promise.all([getEntitlement(db, userId, "user"), clockFor(admin, userId)]);
  const [emails, pushes] = await Promise.all([
    count(admin.from("email_outbound").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "check_in").in("status", ["queued", "sent", "test"]).gte("created_at", clock.dayStart)),
    // Push notifications (phone app); before that migration this counts 0.
    count(admin.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("channel", "push").in("kind", ["morning_checkin", "task_reminder", "evening_checkin"]).in("status", ["queued", "sent", "test"]).gte("created_at", clock.dayStart)),
  ]);
  return { ...decideCheckIn(ent.tier, emails + pushes), tier: ent.tier };
}

export async function bankGate(db: DB, userId: string): Promise<GateResult> {
  const admin = createAdminClient() ?? db;
  const [ent, banks] = await Promise.all([getEntitlement(db, userId, "user"), count(admin.from("financial_connections").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("provider", "plaid"))]);
  return { ...decideBank(ent.tier, banks), tier: ent.tier };
}

/**
 * After each AI call: when this person's spend this month first passes the
 * alert line, record it once (owner follow-up) and log it.
 */
export async function checkUsageAlert(userId: string | null): Promise<void> {
  if (!userId) return;
  const admin = createAdminClient();
  if (!admin) return;
  try {
    const clock = await clockFor(admin, userId);
    const { data } = await admin.rpc("ai_cost_since", { since: clock.monthStart, uid: userId });
    const usd = Number(data) || 0;
    if (usd < USAGE_ALERT_USD) return;
    const month = clock.monthStart.slice(0, 10);
    const { error } = await admin.from("usage_alerts").insert({ user_id: userId, month: monthStart(localDate(clock.tz)), kind: "ai_cost", amount_usd: usd });
    if (!error) logWarn("billing", "usage alert: AI spend passed the alert line", { userId, month, usd: Math.round(usd * 100) / 100 });
  } catch {
    // Alerts are best effort.
  }
}

export { PLAN_LIMITS };
