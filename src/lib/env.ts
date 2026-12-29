import "server-only";
import { logWarn } from "@/lib/observability/log";

/**
 * Server-side environment access. Secrets are only ever read here, from
 * server code. Nothing in this module may be imported into a Client Component
 * (enforced by `server-only`).
 */

function read(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

export function supabaseUrl(): string {
  const url = read("NEXT_PUBLIC_SUPABASE_URL");
  if (!url) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL. See .env.example.");
  return url;
}

export function supabasePublishableKey(): string {
  const key = read("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") ?? read("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY). See .env.example.");
  }
  return key;
}

/** Service-role / secret key. Bypasses RLS — server-only, used for cron and webhooks. */
export function supabaseServiceKey(): string | undefined {
  return read("SUPABASE_SECRET_KEY") ?? read("SUPABASE_SERVICE_ROLE_KEY");
}

export const OPENAI_DEFAULT_BASE_URL = "https://api.openai.com/v1";

/**
 * OPENAI_BASE_URL is for automated tests only: it is honoured solely when it
 * points at this machine (a local mock of the Responses API) and never on a
 * Vercel production deployment. Anything else — including an unset value —
 * means the real OpenAI API. (The SDK would otherwise read the variable
 * implicitly, so the base URL is always passed explicitly.)
 */
export function testBaseURL(value: string | undefined, vercelEnv: string | undefined): string | null {
  if (!value || vercelEnv === "production") return null;
  try {
    const url = new URL(value);
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]";
    return loopback && (url.protocol === "http:" || url.protocol === "https:") ? url.toString().replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}

/**
 * Small, low-cost default. gpt-5-mini was shut down by OpenAI on 2026-12-11
 * (replacement list: https://developers.openai.com/api/docs/deprecations).
 * Override with OPENAI_MODEL, e.g. "gpt-6.1-terra" for a larger model.
 */
export const DEFAULT_OPENAI_MODEL = "gpt-6-luna";

/**
 * Models OpenAI has shut down, with the cheap replacement used instead, so an
 * old OPENAI_MODEL value (e.g. copied from .env.example) can't silently turn
 * every AI feature off.
 */
const RETIRED_MODELS: Record<string, string> = {
  "gpt-5": "gpt-6-luna",
  "gpt-5-mini": "gpt-6-luna",
  "gpt-5-nano": "gpt-6-luna",
};

export function currentModel(model: string): string {
  const m = model.trim().toLowerCase();
  const base = m.replace(/-\d{4}-\d{2}-\d{2}$/, "");
  return RETIRED_MODELS[base] ?? model.trim();
}

export function openAIConfig(): { apiKey: string; model: string; baseURL: string } | null {
  const apiKey = read("OPENAI_API_KEY");
  if (!apiKey) return null;
  return {
    apiKey,
    model: currentModel(read("OPENAI_MODEL") ?? DEFAULT_OPENAI_MODEL),
    baseURL: testBaseURL(read("OPENAI_BASE_URL"), read("VERCEL_ENV")) ?? OPENAI_DEFAULT_BASE_URL,
  };
}

export type SmsMode = "disabled" | "test" | "live";

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  fromNumber?: string;
  messagingServiceSid?: string;
}

export function twilioConfig(): TwilioConfig | null {
  const accountSid = read("TWILIO_ACCOUNT_SID");
  const authToken = read("TWILIO_AUTH_TOKEN");
  // TWILIO_PHONE_NUMBER and TWILIO_FROM_NUMBER are accepted interchangeably.
  const fromNumber = read("TWILIO_PHONE_NUMBER") ?? read("TWILIO_FROM_NUMBER");
  const messagingServiceSid = read("TWILIO_MESSAGING_SERVICE_SID");
  if (!accountSid || !authToken || (!fromNumber && !messagingServiceSid)) return null;
  return { accountSid, authToken, fromNumber, messagingServiceSid };
}

/**
 * SMS_MODE controls delivery:
 *   disabled — nothing is recorded or sent
 *   test     — (default) messages are recorded with status "test", never sent
 *   live     — messages are sent through Twilio (requires Twilio credentials)
 * "live" silently degrades to "test" if Twilio credentials are missing.
 */
export function smsMode(): SmsMode {
  const raw = read("SMS_MODE")?.toLowerCase();
  if (raw === "disabled") return "disabled";
  if (raw === "live") return twilioConfig() ? "live" : "test";
  return "test";
}

/**
 * Public base URL Twilio calls for webhooks (e.g. an ngrok tunnel during a
 * local demo). Falls back to NEXT_PUBLIC_APP_URL. Used only to verify
 * X-Twilio-Signature, which is computed over the exact URL Twilio requested.
 */
export function twilioWebhookBaseUrl(): string | undefined {
  return (read("TWILIO_WEBHOOK_BASE_URL") ?? read("NEXT_PUBLIC_APP_URL"))?.replace(/\/$/, "");
}

/** Override for the Twilio REST API origin. Only for automated tests against a mock server. */
export function twilioApiBaseUrl(): string {
  return (read("TWILIO_API_BASE_URL") ?? "https://api.twilio.com").replace(/\/$/, "");
}

export type PhoneVerificationMode = "off" | "test" | "twilio";

/** Twilio Verify service (Twilio Console → Verify → Services), e.g. "VA…". */
export function twilioVerifyServiceSid(): string | undefined {
  return read("TWILIO_VERIFY_SERVICE_SID");
}

/**
 * PHONE_VERIFICATION_MODE:
 *   twilio  codes are texted by Twilio Verify (needs TWILIO_ACCOUNT_SID,
 *           TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID). This is also
 *           the default when those three are set and the mode is unset.
 *   test    local development only: codes are generated and checked in-app
 *           and shown on screen instead of being texted. Refused in production.
 *   off     no verification flow is offered.
 * "twilio" without its settings falls back to "off".
 */
export function phoneVerificationMode(): PhoneVerificationMode {
  const raw = read("PHONE_VERIFICATION_MODE")?.toLowerCase();
  const twilioReady = Boolean(read("TWILIO_ACCOUNT_SID") && read("TWILIO_AUTH_TOKEN") && twilioVerifyServiceSid());
  if (raw === "test") return process.env.NODE_ENV === "production" ? "off" : "test";
  if (raw === "off") return "off";
  if (raw === "twilio" || raw === undefined) return twilioReady ? "twilio" : "off";
  return "off";
}

/** Override for the Twilio Verify API origin. Only for automated tests: loopback only, never on Vercel production. */
export function twilioVerifyApiBaseUrl(): string {
  return testBaseURL(read("TWILIO_VERIFY_API_BASE_URL"), read("VERCEL_ENV")) ?? "https://verify.twilio.com";
}

/**
 * Whether a verified number is required for any SMS (outbound and inbound).
 * REQUIRE_PHONE_VERIFICATION=true/false decides when set. When unset it is
 * required whenever texts really go out (SMS_MODE=live), so a mistyped or
 * someone else's number never receives Arovenna texts.
 */
export function requirePhoneVerification(): boolean {
  const raw = read("REQUIRE_PHONE_VERIFICATION")?.toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return smsMode() === "live";
}

/** Secret used to hash verification codes (HMAC). */
export function phoneVerificationSecret(): string | undefined {
  return read("PHONE_VERIFICATION_SECRET");
}

export function cronSecret(): string | undefined {
  return read("CRON_SECRET");
}

/** Public base URL, used for auth email redirects and Twilio signature checks. */
/** "production" | "preview" | "development" on Vercel; undefined elsewhere. */
export function vercelEnv(): string | undefined {
  return read("VERCEL_ENV");
}

export function appUrl(): string | undefined {
  return read("NEXT_PUBLIC_APP_URL")?.replace(/\/$/, "");
}

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
}

/** Google OAuth client (Google Cloud Console → Credentials → OAuth client ID, type "Web application"). */
export function googleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = read("GOOGLE_CLIENT_ID");
  const clientSecret = read("GOOGLE_CLIENT_SECRET");
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/**
 * 32-byte key (base64 or hex) used to encrypt OAuth tokens and OAuth state
 * with AES-256-GCM. Generate with `openssl rand -base64 32`. Server-only.
 * Rotating it invalidates stored tokens (users reconnect).
 */
export function integrationsEncryptionKey(): Buffer | null {
  const raw = read("INTEGRATIONS_ENCRYPTION_KEY");
  if (!raw) return null;
  const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

export type PlaidEnv = "sandbox" | "production";
export interface PlaidConfig {
  clientId: string;
  secret: string;
  env: PlaidEnv;
  baseURL: string;
}

/**
 * Plaid (bank connections). PLAID_ENV is "sandbox" (default; test
 * institutions and fake data) or "production". PLAID_API_TEST_BASE_URL is
 * for automated tests only and, like OPENAI_BASE_URL, is honoured solely for
 * a loopback address and never on a Vercel production deployment.
 */
export function plaidConfig(): PlaidConfig | null {
  const clientId = read("PLAID_CLIENT_ID");
  const secret = read("PLAID_SECRET");
  if (!clientId || !secret) return null;
  const env: PlaidEnv = read("PLAID_ENV")?.toLowerCase() === "production" ? "production" : "sandbox";
  const test = testBaseURL(read("PLAID_API_TEST_BASE_URL"), read("VERCEL_ENV"));
  return { clientId, secret, env, baseURL: test ?? `https://${env}.plaid.com` };
}


let warnedGoogleOverride = false;

/**
 * Override for all Google endpoints. Only for automated tests against a mock
 * server on this machine: like OPENAI_BASE_URL, it is honoured solely for an
 * http(s) loopback URL (localhost, 127.0.0.1, [::1]) and never on a Vercel
 * production deployment. Anything else falls back to the real Google
 * endpoints, so the client secret, codes and tokens can never be sent to
 * another host.
 */
export function googleTestBaseUrl(): string | undefined {
  const value = read("GOOGLE_API_TEST_BASE_URL");
  const allowed = testBaseURL(value, vercelEnv());
  if (value && !allowed && !warnedGoogleOverride) {
    warnedGoogleOverride = true;
    // The value itself is never logged.
    logWarn("integrations", "GOOGLE_API_TEST_BASE_URL ignored (production, or not an http(s) loopback URL)");
  }
  return allowed ?? undefined;
}

export type EmailMode = "disabled" | "test" | "live";

export interface ResendConfig {
  apiKey: string;
  /** Verified sender, e.g. "Arovenna <hello@mail.your-domain.com>". */
  from: string;
  /**
   * Domain that receives replies through Resend inbound (EMAIL_REPLY_DOMAIN,
   * e.g. "reply.your-domain.com"). Defaults to the EMAIL_FROM domain.
   */
  replyDomain: string;
}

function addressDomain(from: string): string | undefined {
  return /@([a-z0-9.-]+\.[a-z]{2,})>?\s*$/i.exec(from)?.[1]?.toLowerCase();
}

/** Resend credentials. RESEND_API_KEY and EMAIL_FROM are required to send real email. */
export function resendConfig(): ResendConfig | null {
  const apiKey = read("RESEND_API_KEY");
  const from = read("EMAIL_FROM");
  if (!apiKey || !from) return null;
  const replyDomain = read("EMAIL_REPLY_DOMAIN")?.toLowerCase().replace(/^@/, "") ?? addressDomain(from);
  return replyDomain ? { apiKey, from, replyDomain } : null;
}

/**
 * EMAIL_MODE controls email delivery (same semantics as SMS_MODE):
 *   disabled — nothing is recorded or sent
 *   test     — (default) emails are recorded with status "test", never sent
 *   live     — sent through Resend (requires RESEND_API_KEY and EMAIL_FROM;
 *              silently degrades to "test" without them)
 * Automated tests never set "live", so they can't send real email.
 */
export function emailMode(): EmailMode {
  const raw = read("EMAIL_MODE")?.toLowerCase();
  if (raw === "disabled") return "disabled";
  if (raw === "live") return resendConfig() ? "live" : "test";
  return "test";
}

/**
 * Server switch for scheduled email check-ins (/api/cron/email). Off unless
 * EMAIL_SCHEDULE_ENABLED is exactly "true", so deploying the code never starts
 * sending on its own. EMAIL_MODE still decides whether emails are real.
 */
export function emailScheduleEnabled(): boolean {
  return read("EMAIL_SCHEDULE_ENABLED")?.toLowerCase() === "true";
}

/** Signing secret of the Resend inbound webhook (whsec_...). Required to accept replies. */
export function resendWebhookSecret(): string | undefined {
  return read("RESEND_WEBHOOK_SECRET");
}

/** Override for the Resend API origin. Only for automated tests against a mock server. */
export function resendApiBaseUrl(): string {
  return (read("RESEND_API_BASE_URL") ?? "https://api.resend.com").replace(/\/$/, "");
}

/**
 * The internal /design route (design-system and typography review). Always
 * on in development; in production only with DESIGN_PREVIEW=true.
 */
export function designPreviewEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || read("DESIGN_PREVIEW") === "true";
}

/**
 * Emails allowed to open the owner-only waitlist dashboard (comma-separated,
 * case-insensitive). Unset means nobody can open it.
 */
export function waitlistOwnerEmails(): string[] {
  return (read("WAITLIST_OWNER_EMAILS") ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Cloudflare Turnstile secret for the early-access form. Optional: without it the form relies on the honeypot and rate limits. */
export function turnstileSecretKey(): string | undefined {
  return read("TURNSTILE_SECRET_KEY");
}

/**
 * Push notifications.
 *   PUSH_MODE        "live" (default) sends; "disabled" sends nothing.
 *   WEB_PUSH_*       VAPID keys for browsers (`npx web-push generate-vapid-keys`).
 *                    Without them, push works in the phone app only.
 *   EXPO_ACCESS_TOKEN optional; only needed if "enhanced push security" is on in Expo.
 * Expo's push service and Web Push are both free.
 */
export type PushMode = "disabled" | "live";

export function pushMode(): PushMode {
  return read("PUSH_MODE")?.toLowerCase() === "disabled" ? "disabled" : "live";
}

export interface WebPushConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export function webPushConfig(): WebPushConfig | null {
  const publicKey = read("WEB_PUSH_PUBLIC_KEY");
  const privateKey = read("WEB_PUSH_PRIVATE_KEY");
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: read("WEB_PUSH_SUBJECT") ?? "mailto:support@arovenna.com" };
}

export function expoAccessToken(): string | undefined {
  return read("EXPO_ACCESS_TOKEN");
}

function readNumber(name: string, fallback: number): number {
  const n = Number(read(name));
  return Number.isFinite(n) && n >= 0 && read(name) !== undefined ? n : fallback;
}

/**
 * Spending caps across everyone, per calendar month (UTC). Past a cap the
 * app falls back to its templates (AI) or stops sending (texts) until the
 * month ends, so a bug or abuse can never run up an open-ended bill. Set
 * the same numbers as hard limits in the OpenAI and Twilio dashboards.
 */
export function aiMonthlyBudgetUsd(): number {
  return readNumber("AI_MONTHLY_BUDGET_USD", 150);
}

/**
 * Absolute monthly ceiling on texts for everyone (both ways). Unset: it
 * grows with the number of Pro subscribers (see textBudget in billing/gate.ts).
 */
export function smsMonthlyBudgetTexts(): number | null {
  const n = readNumber("SMS_MONTHLY_BUDGET_TEXTS", -1);
  return n >= 0 ? n : null;
}

export interface StripeConfig {
  secretKey: string;
  webhookSecret: string | undefined;
  prices: { month: string; year: string };
}

/**
 * Stripe (web payments for Pro). STRIPE_SECRET_KEY plus the two recurring
 * Price ids are required to sell; STRIPE_WEBHOOK_SECRET (whsec_...) is
 * required to record purchases. Without them the upgrade button says Pro
 * isn't on sale yet.
 */
export function stripeConfig(): StripeConfig | null {
  const secretKey = read("STRIPE_SECRET_KEY");
  const month = read("STRIPE_PRICE_PRO_MONTHLY");
  const year = read("STRIPE_PRICE_PRO_YEARLY");
  if (!secretKey || !month || !year) return null;
  return { secretKey, webhookSecret: read("STRIPE_WEBHOOK_SECRET"), prices: { month, year } };
}

/** Override for the Stripe API origin. Only for automated tests against a local mock (loopback, never production). */
export function stripeApiBaseUrl(): string {
  return testBaseURL(read("STRIPE_API_TEST_BASE_URL"), read("VERCEL_ENV")) ?? "https://api.stripe.com";
}

/**
 * RevenueCat (App Store and Google Play subscriptions). The webhook's
 * Authorization header must equal REVENUECAT_WEBHOOK_AUTH. The entitlement
 * that means Pro is REVENUECAT_ENTITLEMENT (default "pro").
 */
export function revenueCatConfig(): { webhookAuth: string; entitlement: string } | null {
  const webhookAuth = read("REVENUECAT_WEBHOOK_AUTH");
  if (!webhookAuth) return null;
  return { webhookAuth, entitlement: read("REVENUECAT_ENTITLEMENT") ?? "pro" };
}

/**
 * PLANS_ENFORCED=true turns on the Free limits (launch day). Until then
 * everyone keeps every feature, as the Subscription policy promises, while
 * usage is still metered and the spending caps still apply.
 */
export function plansEnforced(): boolean {
  return read("PLANS_ENFORCED")?.toLowerCase() === "true";
}

/** Pro can be bought on the web: Stripe is set up and plans are on. */
export function proOnSale(): boolean {
  return plansEnforced() && stripeConfig() !== null && Boolean(stripeConfig()?.webhookSecret);
}
