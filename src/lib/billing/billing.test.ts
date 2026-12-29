import { describe, expect, it } from "vitest";
import { activeSubscription, grantsPro, PLAN_LIMITS, PRICES, withinMoneyBack } from "./plans";
import { decideAI, decideBank, decideCheckIn, decideEmail, decideText, offersUpgrade, type AIUsageNumbers } from "./limits";
import { signStripePayload, verifyStripeSignature } from "./stripe-signature";
import { mapStripeStatus, stripeSubscriptionRow } from "./stripe-map";
import { candidateUserIds, changeFor, intervalFromProduct, storeSource } from "./revenuecat-map";

const NOW = new Date("2027-02-20T12:00:00Z");
const zero: AIUsageNumbers = { advisorToday: 0, advisorMonth: 0, onboardingDrafts: 0, costMonth: 0, globalCostMonth: 0, globalBudgetUsd: 150 };

describe("plans", () => {
  it("has the prices Derick set", () => {
    expect(PRICES.month.usd).toBe(14.99);
    expect(PRICES.year.usd).toBe(119.99);
  });
  it("matches the published limits", () => {
    expect(PLAN_LIMITS.free.advisorPerDay).toBe(3);
    expect(PLAN_LIMITS.pro.advisorPerDay).toBe(50);
    expect(PLAN_LIMITS.pro.advisorPerMonth).toBe(1500);
    expect(PLAN_LIMITS.pro.textsPerMonth).toBe(600);
    expect(PLAN_LIMITS.pro.banks).toBe(3);
    expect(PLAN_LIMITS.free.textsPerMonth).toBe(0);
    expect(PLAN_LIMITS.free.banks).toBe(0);
  });
  it("grants Pro only for live subscriptions", () => {
    expect(grantsPro({ status: "active", current_period_end: "2027-03-01T00:00:00Z" }, NOW)).toBe(true);
    expect(grantsPro({ status: "past_due", current_period_end: "2027-03-01T00:00:00Z" }, NOW)).toBe(true);
    expect(grantsPro({ status: "active", current_period_end: "2027-02-19T00:00:00Z" }, NOW)).toBe(false);
    expect(grantsPro({ status: "active", current_period_end: "2027-02-20T08:00:00Z" }, NOW)).toBe(true); // grace
    for (const status of ["canceled", "expired", "refunded", "incomplete"] as const) expect(grantsPro({ status, current_period_end: "2027-03-01T00:00:00Z" }, NOW)).toBe(false);
  });
  it("picks the longest-running live subscription", () => {
    const subs = [
      { id: "a", status: "active" as const, current_period_end: "2027-03-01T00:00:00Z" },
      { id: "b", status: "active" as const, current_period_end: "2028-02-01T00:00:00Z" },
      { id: "c", status: "expired" as const, current_period_end: "2029-01-01T00:00:00Z" },
    ];
    expect(activeSubscription(subs, NOW)?.id).toBe("b");
    expect(activeSubscription([], NOW)).toBeNull();
  });
  it("counts the money-back window from the first payment", () => {
    expect(withinMoneyBack("2027-01-25T12:00:00Z", NOW)).toBe(true);
    expect(withinMoneyBack("2027-01-20T11:00:00Z", NOW)).toBe(false);
    expect(withinMoneyBack(null, NOW)).toBe(false);
  });
});

describe("AI limits", () => {
  it("gives Free 3 advisor messages a day and offers Pro after", () => {
    expect(decideAI("free", "advisor", { ...zero, advisorToday: 2 }).ok).toBe(true);
    const d = decideAI("free", "advisor", { ...zero, advisorToday: 3 });
    expect(d).toMatchObject({ ok: false, reason: "daily_limit" });
    expect(!d.ok && d.message).toContain("Pro");
    expect(offersUpgrade("free", "daily_limit")).toBe(true);
  });
  it("gives Pro 50 a day and 1,500 a month, without an upgrade offer", () => {
    expect(decideAI("pro", "advisor", { ...zero, advisorToday: 49 }).ok).toBe(true);
    expect(decideAI("pro", "advisor", { ...zero, advisorToday: 50 })).toMatchObject({ ok: false, reason: "daily_limit" });
    expect(decideAI("pro", "advisor", { ...zero, advisorMonth: 1500 })).toMatchObject({ ok: false, reason: "monthly_limit" });
    expect(offersUpgrade("pro", "daily_limit")).toBe(false);
  });
  it("keeps AI planning for Pro; Free gets templates", () => {
    expect(decideAI("free", "planning", zero)).toMatchObject({ ok: false, reason: "upgrade" });
    expect(decideAI("pro", "planning", zero).ok).toBe(true);
    expect(decideAI("demo", "planning", zero).ok).toBe(true);
  });
  it("lets Free draft its first plan with AI a few times", () => {
    expect(decideAI("free", "onboarding", { ...zero, onboardingDrafts: 2 }).ok).toBe(true);
    expect(decideAI("free", "onboarding", { ...zero, onboardingDrafts: 3 }).ok).toBe(false);
    expect(decideAI("pro", "onboarding", { ...zero, onboardingDrafts: 300 }).ok).toBe(true);
  });
  it("falls back to templates past a person's cost cap or the global budget", () => {
    expect(decideAI("pro", "advisor", { ...zero, costMonth: 6 })).toMatchObject({ ok: false, reason: "cost_cap" });
    expect(decideAI("pro", "background", { ...zero, globalCostMonth: 150 })).toMatchObject({ ok: false, reason: "budget" });
    expect(decideAI("pro", "background", { ...zero, advisorToday: 999 }).ok).toBe(true);
    expect(offersUpgrade("free", "budget")).toBe(false);
  });
});

describe("texts, email and banks", () => {
  const t = { textsMonth: 0, globalTextsMonth: 0, globalBudgetTexts: 3000 };
  it("texts are Pro, 600 a month both ways, under a global cap", () => {
    expect(decideText("free", t)).toMatchObject({ ok: false, reason: "upgrade" });
    expect(decideText("pro", { ...t, textsMonth: 599 }).ok).toBe(true);
    expect(decideText("pro", { ...t, textsMonth: 600 })).toMatchObject({ ok: false, reason: "monthly_limit" });
    expect(decideText("pro", { ...t, globalTextsMonth: 3000 })).toMatchObject({ ok: false, reason: "budget" });
  });
  it("email works on every plan; the advisor's own check-ins are capped per day", () => {
    expect(decideEmail("free").ok).toBe(true);
    expect(decideEmail("pro").ok).toBe(true);
    expect(decideCheckIn("free", 1).ok).toBe(true);
    expect(decideCheckIn("free", 2)).toMatchObject({ ok: false, reason: "daily_limit" });
    expect(decideCheckIn("pro", 5).ok).toBe(true);
    expect(decideCheckIn("pro", 6).ok).toBe(false);
    expect(decideCheckIn("demo", 0).ok).toBe(false);
  });
  it("banks: none on Free, 3 on Pro", () => {
    expect(decideBank("free", 0)).toMatchObject({ ok: false, reason: "upgrade" });
    expect(decideBank("pro", 2).ok).toBe(true);
    expect(decideBank("pro", 3)).toMatchObject({ ok: false, reason: "bank_limit" });
  });
});

describe("Stripe", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated" });
  it("accepts a correctly signed, fresh payload", () => {
    const now = 1_800_000_000;
    expect(verifyStripeSignature(body, signStripePayload(body, secret, now), secret, now)).toBe(true);
  });
  it("refuses tampering, wrong secrets, replays and junk", () => {
    const now = 1_800_000_000;
    const header = signStripePayload(body, secret, now);
    expect(verifyStripeSignature(`${body} `, header, secret, now)).toBe(false);
    expect(verifyStripeSignature(body, header, "whsec_other", now)).toBe(false);
    expect(verifyStripeSignature(body, header, secret, now + 301)).toBe(false);
    expect(verifyStripeSignature(body, null, secret, now)).toBe(false);
    expect(verifyStripeSignature(body, "t=abc,v1=xyz", secret, now)).toBe(false);
  });
  it("maps statuses and reads the period from the item on newer API versions", () => {
    expect(mapStripeStatus("trialing")).toBe("active");
    expect(mapStripeStatus("unpaid")).toBe("past_due");
    expect(mapStripeStatus("incomplete_expired")).toBe("incomplete");
    const row = stripeSubscriptionRow({
      id: "sub_1",
      customer: "cus_1",
      status: "active",
      start_date: 1_800_000_000,
      cancel_at_period_end: false,
      items: { data: [{ current_period_end: 1_802_592_000, price: { id: "price_y", recurring: { interval: "year" } } }] },
    });
    expect(row).toMatchObject({ source: "stripe", status: "active", interval: "year", provider_customer_id: "cus_1", provider_subscription_id: "sub_1", product_id: "price_y" });
    expect(row.current_period_end).toBe(new Date(1_802_592_000 * 1000).toISOString());
  });
});

describe("RevenueCat", () => {
  const uid = "6f1c2a7e-3b9d-4c1a-9e2f-0a1b2c3d4e5f";
  it("finds our account id among the event's ids", () => {
    expect(candidateUserIds({ id: "1", type: "X", app_user_id: "$RCAnonymousID:abc", aliases: [uid.toUpperCase()] })).toEqual([uid]);
  });
  it("maps stores and product intervals", () => {
    expect(storeSource("APP_STORE")).toBe("app_store");
    expect(storeSource("PLAY_STORE")).toBe("play_store");
    expect(storeSource("STRIPE")).toBeNull();
    expect(intervalFromProduct("arovenna_pro_yearly")).toBe("year");
    expect(intervalFromProduct("arovenna_pro_monthly")).toBe("month");
  });
  it("turns events into changes", () => {
    const base = { id: "e", app_user_id: uid, entitlement_ids: ["pro"], expiration_at_ms: Date.parse("2027-03-20T00:00:00Z") };
    expect(changeFor({ ...base, type: "INITIAL_PURCHASE", purchased_at_ms: Date.parse("2027-02-20T00:00:00Z") }, "pro", NOW)).toMatchObject({ status: "active", cancel_at_period_end: false, started_at: "2027-02-20T00:00:00.000Z" });
    expect(changeFor({ ...base, type: "CANCELLATION", cancel_reason: "UNSUBSCRIBE" }, "pro", NOW)).toMatchObject({ cancel_at_period_end: true });
    expect(changeFor({ ...base, type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT" }, "pro", NOW)).toMatchObject({ status: "refunded" });
    expect(changeFor({ ...base, type: "EXPIRATION" }, "pro", NOW)).toMatchObject({ status: "expired" });
    expect(changeFor({ ...base, type: "BILLING_ISSUE" }, "pro", NOW)).toMatchObject({ status: "past_due" });
    expect(changeFor({ ...base, type: "RENEWAL", entitlement_ids: ["other"] }, "pro", NOW)).toBeNull();
    expect(changeFor({ ...base, type: "TEST" }, "pro", NOW)).toBeNull();
  });
});
