/**
 * Push notifications against a real Supabase stack: device registration from
 * the phone app (Bearer token), RLS on push_devices, the dispatcher sending a
 * reminder and today's next step through a fake Expo push service, dedupe,
 * and dead devices being removed. Run with `npm run test:integration`.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { localDate } from "@/lib/time";

const URL_ = process.env.INTEGRATION_SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE = process.env.INTEGRATION_SUPABASE_PUBLISHABLE_KEY ?? "";
const SECRET = process.env.INTEGRATION_SUPABASE_SECRET_KEY ?? "";
const reachable = await fetch(`${URL_}/auth/v1/health`, { headers: { apikey: PUBLISHABLE } }).then((r) => r.ok).catch(() => false);
const enabled = reachable && Boolean(PUBLISHABLE && SECRET);

process.env.NEXT_PUBLIC_SUPABASE_URL = URL_;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE;
process.env.SUPABASE_SECRET_KEY = SECRET;

const TOKEN_OK = "ExponentPushToken[integration-ok-0001]";
const TOKEN_GONE = "ExponentPushToken[integration-gone-0001]";

/** Fake Expo push service: records messages; one token is "uninstalled". */
const expoSent: { to: string; title: string; body: string; data: { path: string } }[] = [];
const realFetch = globalThis.fetch;
function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("https://exp.host/")) return realFetch(input, init);
  const msgs = JSON.parse(String(init?.body)) as typeof expoSent;
  expoSent.push(...msgs);
  const data = msgs.map((m) => (m.to === TOKEN_GONE ? { status: "error", message: "not registered", details: { error: "DeviceNotRegistered" } } : { status: "ok", id: `t-${expoSent.length}` }));
  return Promise.resolve(new Response(JSON.stringify({ data }), { status: 200, headers: { "Content-Type": "application/json" } }));
}

let admin: SupabaseClient;
const user = { id: "", token: "", db: null as unknown as SupabaseClient };

describe.skipIf(!enabled)("push notifications (real Supabase, RLS)", () => {
  beforeAll(async () => {
    globalThis.fetch = fakeFetch as typeof fetch;
    admin = createClient(URL_, SECRET, { auth: { persistSession: false } });
    const email = `it-push-${Date.now()}@lifepilot.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: "integration-pass-1", email_confirm: true });
    if (error) throw error;
    user.id = data.user.id;
    user.db = createClient(URL_, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: s } = await user.db.auth.signInWithPassword({ email, password: "integration-pass-1" });
    user.token = s.session!.access_token;
    await admin.from("profiles").update({ timezone: "UTC", onboarding_completed_at: new Date().toISOString() }).eq("id", user.id);
  });

  afterAll(async () => {
    globalThis.fetch = realFetch;
    if (user.id) await admin.auth.admin.deleteUser(user.id);
  });

  it("registers the phone from the app's Bearer token, never from the body, and refuses guests", async () => {
    const { POST, DELETE } = await import("@/app/api/push/devices/route");
    const req = (method: string, headers: Record<string, string>, body: unknown) =>
      new NextRequest("http://localhost/api/push/devices", { method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
    const auth = { Authorization: `Bearer ${user.token}` };

    expect((await POST(req("POST", { Authorization: "Bearer nope" }, { kind: "expo", token: TOKEN_OK, platform: "ios" }))).status).toBe(401);
    const anon = createClient(URL_, PUBLISHABLE, { auth: { persistSession: false } });
    const { data: guest } = await anon.auth.signInAnonymously();
    expect((await POST(req("POST", { Authorization: `Bearer ${guest.session!.access_token}` }, { kind: "expo", token: TOKEN_OK, platform: "ios" }))).status).toBe(401);
    expect((await POST(req("POST", auth, { kind: "expo", token: TOKEN_OK, platform: "ios", user_id: "00000000-0000-0000-0000-000000000000" }))).status).toBe(400);

    expect((await POST(req("POST", auth, { kind: "expo", token: TOKEN_OK, platform: "ios", label: "iPhone" }))).status).toBe(200);
    expect((await POST(req("POST", auth, { kind: "expo", token: TOKEN_OK, platform: "ios", label: "iPhone" }))).status).toBe(200); // idempotent
    expect((await POST(req("POST", auth, { kind: "expo", token: TOKEN_GONE, platform: "android" }))).status).toBe(200);

    // The owner sees their devices; they can't write them directly.
    const { data: mine } = await user.db.from("push_devices").select("token").order("token");
    expect(mine?.map((d) => d.token)).toEqual([TOKEN_GONE, TOKEN_OK]);
    const direct = await user.db.from("push_devices").insert({ user_id: user.id, kind: "expo", token: "ExponentPushToken[sneaky-000000001]", platform: "ios" });
    expect(direct.error?.code).toBe("42501");

    // Turning off removes only that device.
    expect((await DELETE(req("DELETE", auth, { token: "ExponentPushToken[not-mine-0000001]" }))).status).toBe(200);
    expect((await admin.from("push_devices").select("id").eq("user_id", user.id)).data).toHaveLength(2);
  });

  it("sends a due reminder and today's next step, once, and drops uninstalled devices", async () => {
    const { runPushDispatch } = await import("./dispatch");
    const today = localDate("UTC");
    await admin.from("notification_preferences").update({ morning_checkin_time: "08:00", quiet_hours_start: null, quiet_hours_end: null }).eq("user_id", user.id);
    await admin.from("reminders").insert({ user_id: user.id, title: "Drink water", remind_at: "08:00" });
    await admin.from("tasks").insert({ user_id: user.id, task_date: today, title: "Write 300 words", is_priority: true, status: "pending" });

    const now = new Date(`${today}T08:05:00Z`);
    const first = await runPushDispatch(admin as never, now, 15);
    // (Other users in a shared local database may be checked too; only this user has anything due.)
    expect(first.usersChecked).toBeGreaterThanOrEqual(1);
    expect(first).toMatchObject({ due: 2, sent: 2, failed: 0 });
    const titles = expoSent.filter((m) => m.to === TOKEN_OK).map((m) => m.title).sort();
    expect(titles).toEqual(["Drink water", "Today's next step"]);
    expect(expoSent.find((m) => m.title === "Today's next step")?.body).toBe("Write 300 words");
    expect(expoSent.find((m) => m.title === "Drink water")?.data.path).toBe("/notifications");

    // History is recorded per message on the push channel; the uninstalled phone is gone.
    const { data: rows } = await user.db.from("notifications").select("channel, kind, status").order("kind");
    expect(rows).toEqual([
      { channel: "push", kind: "morning_checkin", status: "sent" },
      { channel: "push", kind: "reminder", status: "sent" },
    ]);
    expect((await admin.from("push_devices").select("token").eq("user_id", user.id)).data).toEqual([{ token: TOKEN_OK }]);

    // A second run in the same window sends nothing new.
    const before = expoSent.length;
    const again = await runPushDispatch(admin as never, new Date(`${today}T08:10:00Z`), 15);
    expect(again.sent).toBe(0);
    expect(expoSent.length).toBe(before);
  });

  it("skips advisor check-ins when the plan's daily allowance is used, but never the person's own reminders", async () => {
    const { runPushDispatch } = await import("./dispatch");
    const today = localDate("UTC");
    await admin.from("notification_preferences").update({ evening_checkin_time: "20:30" }).eq("user_id", user.id);
    await admin.from("reminders").insert({ user_id: user.id, title: "Stretch", remind_at: "20:30" });
    const before = expoSent.length;
    const gated: string[] = [];
    const run = await runPushDispatch(admin as never, new Date(`${today}T20:35:00Z`), 15, {
      checkIn: async (id) => {
        gated.push(id);
        return false;
      },
    });
    expect(gated).toContain(user.id);
    expect(run.sent).toBe(1);
    expect(expoSent.slice(before).map((m) => m.title)).toEqual(["Stretch"]);
  });

  it("sends a test push to the user's phone on request, at most once a minute", async () => {
    vi.resetModules();
    const { POST } = await import("@/app/api/push/test/route");
    const req = () => new NextRequest("http://localhost/api/push/test", { method: "POST", headers: { Authorization: `Bearer ${user.token}` } });
    const first = await POST(req());
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ sent: true, devices: 1 });
    expect((await POST(req())).status).toBe(429);
  });
});
