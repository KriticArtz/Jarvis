/**
 * Plans end to end against a real Supabase stack: entitlement, the plan
 * checks, and both webhooks (signed Stripe events, RevenueCat events).
 * Run: npm run test:integration (needs `supabase start`). Skips itself if the
 * stack isn't reachable. Nothing reaches Stripe or RevenueCat.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DB } from "@/lib/data/db";
import { getEntitlement } from "./entitlement";
import { aiGate, bankGate, checkInGate, emailGate, getUsage, textGate } from "./gate";
import { signStripePayload } from "./stripe-signature";

const URL = process.env.INTEGRATION_SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE = process.env.INTEGRATION_SUPABASE_PUBLISHABLE_KEY ?? "";
const SECRET = process.env.INTEGRATION_SUPABASE_SECRET_KEY ?? "";
const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: PUBLISHABLE } }).then((r) => r.ok).catch(() => false);
const enabled = reachable && Boolean(PUBLISHABLE && SECRET);

const ENV = {
  NEXT_PUBLIC_SUPABASE_URL: URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
  SUPABASE_SECRET_KEY: SECRET,
  PLANS_ENFORCED: "true",
  STRIPE_SECRET_KEY: "sk_test_integration",
  STRIPE_PRICE_PRO_MONTHLY: "price_m",
  STRIPE_PRICE_PRO_YEARLY: "price_y",
  STRIPE_WEBHOOK_SECRET: "whsec_integration",
  REVENUECAT_WEBHOOK_AUTH: "rc-secret",
};
const saved: Record<string, string | undefined> = {};

let admin: DB;
const users: { id: string; db: SupabaseClient }[] = [];

async function makeUser(tag: string) {
  const email = `it-billing-${tag}-${Date.now()}@lifepilot.test`;
  const { data, error } = await (admin as SupabaseClient).auth.admin.createUser({ email, password: "integration-pass-1", email_confirm: true });
  if (error) throw error;
  const db = createClient(URL, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } });
  await db.auth.signInWithPassword({ email, password: "integration-pass-1" });
  const u = { id: data.user.id, db };
  users.push(u);
  return u;
}

async function addUserMessages(userId: string, n: number) {
  const { data: conv } = await admin.from("conversations").insert({ user_id: userId, channel: "app", title: "t" }).select("id").single();
  for (let i = 0; i < n; i++) await admin.from("conversation_messages").insert({ user_id: userId, conversation_id: conv!.id, role: "user", content: `m${i}`, channel: "app" });
}

describe.skipIf(!enabled)("plans (real Supabase)", () => {
  beforeAll(() => {
    for (const [k, v] of Object.entries(ENV)) {
      saved[k] = process.env[k];
      process.env[k] = v;
    }
    admin = createClient(URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });
  });
  afterAll(async () => {
    for (const u of users) await (admin as SupabaseClient).auth.admin.deleteUser(u.id);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it("a new account is Free, with Free's limits", async () => {
    const u = await makeUser("free");
    const ent = await getEntitlement(u.db, u.id, "user");
    expect(ent).toMatchObject({ tier: "free", plan: "free", earlyAccess: false, subscription: null });
    expect((await textGate(u.db, u.id)).ok).toBe(false);
    expect((await emailGate(u.db, u.id)).ok).toBe(true);
    expect((await checkInGate(u.db, u.id)).ok).toBe(true);
    expect((await bankGate(u.db, u.id)).ok).toBe(false);
    expect((await aiGate(u.db, u.id, "planning", { kind: "user" })).ok).toBe(false);
    expect((await aiGate(u.db, u.id, "advisor", { kind: "user" })).ok).toBe(true);
    await addUserMessages(u.id, 3);
    expect(await aiGate(u.db, u.id, "advisor", { kind: "user" })).toMatchObject({ ok: false, reason: "daily_limit", tier: "free" });
    expect((await getUsage(u.db, u.id, "user")).advisorToday).toBe(3);
  });

  it("before launch everyone keeps every feature", async () => {
    const u = await makeUser("early");
    process.env.PLANS_ENFORCED = "false";
    try {
      const ent = await getEntitlement(u.db, u.id, "user");
      expect(ent).toMatchObject({ tier: "pro", plan: "free", earlyAccess: true });
      expect((await aiGate(u.db, u.id, "planning", { kind: "user" })).ok).toBe(true);
    } finally {
      process.env.PLANS_ENFORCED = "true";
    }
  });

  it("a signed Stripe event gives Pro; a bad signature is refused; the same event twice is ignored", async () => {
    const u = await makeUser("stripe");
    const { POST } = await import("@/app/api/billing/stripe/route");
    const now = Math.floor(Date.now() / 1000);
    const event = {
      id: `evt_${Date.now()}`,
      type: "customer.subscription.created",
      data: {
        object: {
          id: `sub_${Date.now()}`,
          customer: "cus_it",
          status: "active",
          metadata: { user_id: u.id },
          start_date: now,
          items: { data: [{ current_period_end: now + 30 * 86400, price: { id: "price_m", recurring: { interval: "month" } } }] },
        },
      },
    };
    const body = JSON.stringify(event);
    const post = (sig: string) => POST(new Request("http://app.test/api/billing/stripe", { method: "POST", body, headers: { "stripe-signature": sig } }) as never);

    expect((await post(signStripePayload(body, "whsec_wrong"))).status).toBe(400);
    expect((await getEntitlement(u.db, u.id, "user")).tier).toBe("free");

    const first = await post(signStripePayload(body, ENV.STRIPE_WEBHOOK_SECRET));
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ result: "done" });
    const ent = await getEntitlement(u.db, u.id, "user");
    expect(ent).toMatchObject({ tier: "pro", plan: "pro" });
    expect(ent.subscription).toMatchObject({ source: "stripe", interval: "month", status: "active" });
    expect((await textGate(u.db, u.id)).ok).toBe(true);
    expect((await bankGate(u.db, u.id)).ok).toBe(true);
    expect((await aiGate(u.db, u.id, "planning", { kind: "user" })).ok).toBe(true);

    const again = await post(signStripePayload(body, ENV.STRIPE_WEBHOOK_SECRET));
    expect(await again.json()).toMatchObject({ result: "duplicate" });

    // The person can see their own plan (Row Level Security), not change it.
    const { data: own } = await u.db.from("subscriptions").select("status");
    expect(own).toHaveLength(1);
    const { error } = await u.db.from("subscriptions").update({ status: "active", current_period_end: "2099-01-01" }).eq("user_id", u.id);
    expect(error).not.toBeNull();

    // Cancelled in Stripe: Pro ends.
    const ended = { ...event, id: `${event.id}_del`, type: "customer.subscription.deleted", data: { object: { ...event.data.object, status: "canceled" } } };
    const endBody = JSON.stringify(ended);
    await POST(new Request("http://app.test/api/billing/stripe", { method: "POST", body: endBody, headers: { "stripe-signature": signStripePayload(endBody, ENV.STRIPE_WEBHOOK_SECRET) } }) as never);
    expect((await getEntitlement(u.db, u.id, "user")).tier).toBe("free");
  });

  it("RevenueCat events give and end Pro for App Store and Google Play purchases", async () => {
    const u = await makeUser("rc");
    const { POST } = await import("@/app/api/billing/revenuecat/route");
    const send = (event: Record<string, unknown>, auth = "rc-secret") =>
      POST(new Request("http://app.test/api/billing/revenuecat", { method: "POST", body: JSON.stringify({ event }), headers: { authorization: auth, "content-type": "application/json" } }) as never);
    const base = { app_user_id: u.id, entitlement_ids: ["pro"], store: "APP_STORE", product_id: "arovenna_pro_yearly", original_transaction_id: `otx_${Date.now()}`, expiration_at_ms: Date.now() + 365 * 86400_000, purchased_at_ms: Date.now() };

    expect((await send({ ...base, id: "rc1", type: "INITIAL_PURCHASE" }, "wrong")).status).toBe(401);
    expect((await send({ ...base, id: `rc1-${Date.now()}`, type: "INITIAL_PURCHASE" })).status).toBe(200);
    let ent = await getEntitlement(u.db, u.id, "user");
    expect(ent).toMatchObject({ tier: "pro" });
    expect(ent.subscription).toMatchObject({ source: "app_store", interval: "year" });

    await send({ ...base, id: `rc2-${Date.now()}`, type: "CANCELLATION", cancel_reason: "UNSUBSCRIBE" });
    ent = await getEntitlement(u.db, u.id, "user");
    expect(ent.subscription?.cancel_at_period_end).toBe(true);
    expect(ent.tier).toBe("pro");

    await send({ ...base, id: `rc3-${Date.now()}`, type: "EXPIRATION" });
    expect((await getEntitlement(u.db, u.id, "user")).tier).toBe("free");
  });
});
