import "server-only";
import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { supabaseServiceKey, turnstileSecretKey, waitlistOwnerEmails } from "@/lib/env";
import { logWarn } from "@/lib/observability/log";
import { isValidTimeZone } from "@/lib/time";
import { EARLY_ACCESS_COPY, EARLY_ACCESS_SOURCES, type EarlyAccessInput } from "./shared";

export type RegisterResult = "joined" | "duplicate" | "rate_limited" | "unavailable";

/** Client IP as reported by the hosting proxy (Vercel sets x-real-ip / x-forwarded-for). */
export function clientIp(headers: Headers): string {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** One-way, keyed hash of the IP: enough to rate-limit, useless if the table leaks. */
export function hashIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(`waitlist-ip:${ip}`).digest("hex");
}

export const TURNSTILE_ACTION = "early-access";
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Cloudflare's published test secrets always answer for hostname "example.com". */
function isTurnstileTestSecret(secret: string): boolean {
  return /^[123]x0{22,}A{2}$/.test(secret);
}

let warnedTurnstileMissing = false;

export interface TurnstileCheck {
  token: string | null | undefined;
  ip: string;
  /** Host the visitor submitted from (the request's Host header), checked against Cloudflare's answer. */
  expectedHost: string | null;
}

/**
 * Verify a Cloudflare Turnstile token server-side (siteverify). The token must
 * be valid, unused, for this form's action and issued on this site's host.
 * Fails closed on any error. Returns true only when Turnstile isn't configured,
 * in which case the honeypot and rate limits still apply.
 */
export async function verifyTurnstile({ token, ip, expectedHost }: TurnstileCheck, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const secret = turnstileSecretKey();
  if (!secret) {
    if (!warnedTurnstileMissing && process.env.VERCEL_ENV === "production") {
      warnedTurnstileMissing = true;
      logWarn("waitlist", "Turnstile is not configured: early-access form relies on honeypot and rate limits only");
    }
    return true;
  }
  if (!token || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip !== "unknown") body.set("remoteip", ip);
    const res = await fetchImpl(TURNSTILE_VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean; action?: string; hostname?: string; "error-codes"?: string[] };
    if (data.success !== true) {
      logWarn("waitlist", "turnstile rejected a submission", { errors: data["error-codes"] ?? [] });
      return false;
    }
    if (isTurnstileTestSecret(secret)) return true;
    if (data.action !== TURNSTILE_ACTION) return false;
    const host = expectedHost?.split(":")[0]?.toLowerCase();
    return !host || data.hostname?.toLowerCase() === host;
  } catch (err) {
    logWarn("waitlist", "turnstile verification failed", { message: (err as Error).message });
    return false;
  }
}

/** Store one signup (validate, rate-limit and de-duplicate happen in the database function). */
export async function registerSignup(input: EarlyAccessInput, ip: string): Promise<RegisterResult> {
  const admin = createAdminClient();
  const secret = supabaseServiceKey();
  if (!admin || !secret) {
    logWarn("waitlist", "early access disabled: SUPABASE_SERVICE_ROLE_KEY is not configured");
    return "unavailable";
  }
  const { data, error } = await admin.rpc("waitlist_register", {
    p_email: input.email,
    p_first_name: input.firstName ?? "",
    p_consent_text: EARLY_ACCESS_COPY.consent,
    p_source: input.source,
    p_ip_hash: hashIp(ip, secret),
  });
  if (error) {
    logWarn("waitlist", "could not register signup", { code: error.code, message: error.message });
    return "unavailable";
  }
  return data === "joined" || data === "duplicate" || data === "rate_limited" ? data : "unavailable";
}

// -----------------------------------------------------------------------------
// Owner dashboard
// -----------------------------------------------------------------------------

export interface WaitlistOwner {
  email: string;
  timeZone: string;
}

/**
 * The signed-in owner, or null. An owner is a confirmed, non-demo account whose
 * email is listed in WAITLIST_OWNER_EMAILS. Checked against the auth server, not
 * only the session cookie.
 */
export async function getWaitlistOwner(): Promise<WaitlistOwner | null> {
  const owners = waitlistOwnerEmails();
  if (owners.length === 0) return null;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub || claims.claims.is_anonymous === true) return null;
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user;
  if (error || !user?.email || !user.email_confirmed_at) return null;
  const email = user.email.toLowerCase();
  if (!owners.includes(email)) return null;
  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle();
  const tz = typeof profile?.timezone === "string" && isValidTimeZone(profile.timezone) ? profile.timezone : "UTC";
  return { email, timeZone: tz };
}

export type TrendBucket = "day" | "week" | "month";
export const TREND_WINDOWS: Record<TrendBucket, number> = { day: 30, week: 12, month: 12 };

export interface WaitlistSignupRow {
  id: string;
  email: string;
  first_name: string | null;
  source: string;
  created_at: string;
}

export interface WaitlistOverview {
  total: number;
  today: number;
  last7: number;
  last30: number;
  /** The 7 days before the last 7, for a week-over-week comparison. */
  prev7: number;
  /** Signups per place on the site they joined from, largest first. */
  sources: { source: string; signups: number }[];
  /** The newest few signups, regardless of search or page. */
  latest: WaitlistSignupRow[];
  trend: { bucketStart: string; signups: number }[];
  rows: WaitlistSignupRow[];
  matching: number;
}

/** Strip characters that have meaning in a PostgREST ilike pattern or filter string. */
export function sanitizeSearch(q: string): string {
  return q.replace(/[%_\\,()*"']/g, " ").trim().slice(0, 100);
}

function admin() {
  const client = createAdminClient();
  if (!client) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  return client;
}

async function countSince(since: Date | null, before?: Date, source?: string): Promise<number> {
  let query = admin().from("waitlist_signups").select("id", { count: "exact", head: true });
  if (since) query = query.gte("created_at", since.toISOString());
  if (before) query = query.lt("created_at", before.toISOString());
  if (source) query = query.eq("source", source);
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Midnight today in the owner's time zone, as an instant. */
function startOfToday(timeZone: string, now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const elapsed = ((get("hour") * 60 + get("minute")) * 60 + get("second")) * 1000 + now.getMilliseconds();
  return new Date(now.getTime() - elapsed);
}

export async function getWaitlistOverview(opts: {
  timeZone: string;
  bucket: TrendBucket;
  search: string;
  page: number;
  pageSize: number;
}): Promise<WaitlistOverview> {
  const now = new Date();
  const day = 86_400_000;
  const q = sanitizeSearch(opts.search);

  let rowsQuery = admin()
    .from("waitlist_signups")
    .select("id, email, first_name, source, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(opts.page * opts.pageSize, opts.page * opts.pageSize + opts.pageSize - 1);
  if (q) rowsQuery = rowsQuery.or(`email.ilike.*${q}*,first_name.ilike.*${q}*`);

  const weekAgo = new Date(now.getTime() - 7 * day);
  const [total, today, last7, last30, prev7, sourceCounts, trendRes, rowsRes, latestRes] = await Promise.all([
    countSince(null),
    countSince(startOfToday(opts.timeZone, now)),
    countSince(weekAgo),
    countSince(new Date(now.getTime() - 30 * day)),
    countSince(new Date(now.getTime() - 14 * day), weekAgo),
    Promise.all(EARLY_ACCESS_SOURCES.map(async (source) => ({ source, signups: await countSince(null, undefined, source) }))),
    admin().rpc("waitlist_trend", { p_bucket: opts.bucket, p_tz: opts.timeZone, p_buckets: TREND_WINDOWS[opts.bucket] }),
    rowsQuery,
    admin().from("waitlist_signups").select("id, email, first_name, source, created_at").order("created_at", { ascending: false }).limit(5),
  ]);
  if (trendRes.error) throw new Error(trendRes.error.message);
  if (rowsRes.error) throw new Error(rowsRes.error.message);
  if (latestRes.error) throw new Error(latestRes.error.message);

  return {
    total,
    today,
    last7,
    last30,
    prev7,
    sources: sourceCounts.filter((s) => s.signups > 0).sort((a, b) => b.signups - a.signups),
    latest: (latestRes.data ?? []) as WaitlistSignupRow[],
    trend: ((trendRes.data ?? []) as { bucket_start: string; signups: number }[]).map((r) => ({
      bucketStart: r.bucket_start,
      signups: r.signups,
    })),
    rows: (rowsRes.data ?? []) as WaitlistSignupRow[],
    matching: rowsRes.count ?? 0,
  };
}

/** Every signup, oldest first, in pages of 1,000 (PostgREST's default cap). */
export async function getAllSignups(): Promise<(WaitlistSignupRow & { consent_at: string })[]> {
  const out: (WaitlistSignupRow & { consent_at: string })[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin()
      .from("waitlist_signups")
      .select("id, email, first_name, source, created_at, consent_at")
      .order("created_at", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as (WaitlistSignupRow & { consent_at: string })[]));
    if (!data || data.length < 1000) return out;
  }
}
