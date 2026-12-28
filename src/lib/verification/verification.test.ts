import { afterEach, describe, expect, it, vi } from "vitest";
import { phoneVerificationMode, requirePhoneVerification } from "@/lib/env";
import { canReceiveSms } from "@/lib/notifications/scheduler";
import { codeMatches, evaluateCode, generateCode, hashCode, type VerificationRecord } from "./codes";
import { TestVerificationProvider, TwilioVerifyProvider } from "./provider";

const SECRET = "test-secret";
const USER = "user-1";
const PHONE = "+15551234567";

function record(overrides: Partial<VerificationRecord> = {}): VerificationRecord {
  return {
    phone: PHONE,
    code_hash: hashCode(SECRET, USER, PHONE, "123456"),
    attempts: 0,
    max_attempts: 5,
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    verified_at: null,
    ...overrides,
  };
}

afterEach(() => vi.unstubAllEnvs());

describe("verification codes", () => {
  it("generates zero-padded 6-digit codes", () => {
    expect(generateCode(() => 42)).toBe("000042");
    expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("binds the hash to the user and the phone number", () => {
    const h = hashCode(SECRET, USER, PHONE, "123456");
    expect(h).not.toContain("123456");
    expect(codeMatches(SECRET, USER, PHONE, "123456", h)).toBe(true);
    expect(codeMatches(SECRET, "user-2", PHONE, "123456", h)).toBe(false);
    expect(codeMatches(SECRET, USER, "+15550000000", "123456", h)).toBe(false);
    expect(codeMatches("other-secret", USER, PHONE, "123456", h)).toBe(false);
  });

  it("evaluates every outcome", () => {
    const base = { currentPhone: PHONE, secret: SECRET, userId: USER };
    expect(evaluateCode({ ...base, record: record(), code: "123456" })).toBe("verified");
    expect(evaluateCode({ ...base, record: record(), code: " 123456 " })).toBe("verified");
    expect(evaluateCode({ ...base, record: record(), code: "654321" })).toBe("invalid_code");
    expect(evaluateCode({ ...base, record: record(), code: "abc" })).toBe("invalid_code");
    expect(evaluateCode({ ...base, record: record({ expires_at: new Date(Date.now() - 1).toISOString() }), code: "123456" })).toBe("expired");
    expect(evaluateCode({ ...base, record: record({ attempts: 5 }), code: "123456" })).toBe("too_many_attempts");
    expect(evaluateCode({ ...base, currentPhone: "+15550000000", record: record(), code: "123456" })).toBe("phone_changed");
    expect(evaluateCode({ ...base, record: record({ verified_at: new Date().toISOString() }), code: "123456" })).toBe("already_verified");
    expect(evaluateCode({ ...base, record: null, code: "123456" })).toBe("not_found");
  });

  it("test provider returns the code so it can be shown in development", async () => {
    const res = await new TestVerificationProvider(() => "111222").start(PHONE);
    expect(res).toEqual({ code: "111222", providerRef: null, devCode: "111222" });
  });
});

describe("verification configuration", () => {
  it("is off by default and never runs test mode in production", () => {
    expect(phoneVerificationMode()).toBe("off");
    vi.stubEnv("PHONE_VERIFICATION_MODE", "test");
    vi.stubEnv("NODE_ENV", "development");
    expect(phoneVerificationMode()).toBe("test");
    vi.stubEnv("NODE_ENV", "production");
    expect(phoneVerificationMode()).toBe("off");
  });

  it("uses Twilio Verify once its settings exist, unless turned off", () => {
    vi.stubEnv("TWILIO_ACCOUNT_SID", "AC123");
    vi.stubEnv("TWILIO_AUTH_TOKEN", "token");
    expect(phoneVerificationMode()).toBe("off");
    vi.stubEnv("TWILIO_VERIFY_SERVICE_SID", "VA123");
    expect(phoneVerificationMode()).toBe("twilio");
    vi.stubEnv("PHONE_VERIFICATION_MODE", "off");
    expect(phoneVerificationMode()).toBe("off");
    vi.stubEnv("PHONE_VERIFICATION_MODE", "twilio");
    vi.stubEnv("TWILIO_VERIFY_SERVICE_SID", "");
    expect(phoneVerificationMode()).toBe("off");
  });

  it("requires verification when texts really go out, unless set explicitly", () => {
    expect(requirePhoneVerification()).toBe(false);
    vi.stubEnv("REQUIRE_PHONE_VERIFICATION", "true");
    expect(requirePhoneVerification()).toBe(true);
    vi.stubEnv("REQUIRE_PHONE_VERIFICATION", "");
    vi.stubEnv("SMS_MODE", "live");
    vi.stubEnv("TWILIO_ACCOUNT_SID", "AC123");
    vi.stubEnv("TWILIO_AUTH_TOKEN", "token");
    vi.stubEnv("TWILIO_PHONE_NUMBER", "+15550000000");
    expect(requirePhoneVerification()).toBe(true);
    vi.stubEnv("REQUIRE_PHONE_VERIFICATION", "false");
    expect(requirePhoneVerification()).toBe(false);
  });

  it("blocks SMS to unverified numbers only when verification is required", () => {
    const prefs = { sms_enabled: true, sms_consent_at: "2026-09-01T00:00:00Z", sms_opted_out_at: null };
    const unverified = { phone: PHONE, phone_verified_at: null };
    const verified = { phone: PHONE, phone_verified_at: "2026-09-02T00:00:00Z" };
    expect(canReceiveSms(unverified, prefs)).toBe(true); // current behavior preserved
    expect(canReceiveSms(unverified, prefs, { requireVerified: true })).toBe(false);
    expect(canReceiveSms(verified, prefs, { requireVerified: true })).toBe(true);
    expect(canReceiveSms(verified, { ...prefs, sms_consent_at: null }, { requireVerified: true })).toBe(false);
  });
});

describe("Twilio Verify provider", () => {
  const config = { accountSid: "AC123", authToken: "token", serviceSid: "VA123", baseUrl: "https://verify.test" };
  function fakeFetch(status: number, body: unknown) {
    return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      void url;
      void init;
      return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    });
  }

  it("starts an SMS verification and stores only Twilio's reference", async () => {
    const f = fakeFetch(201, { sid: "VE1", status: "pending" });
    const res = await new TwilioVerifyProvider(config, f as unknown as typeof fetch).start(PHONE);
    expect(res).toEqual({ code: null, providerRef: "VE1", devCode: null });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://verify.test/v2/Services/VA123/Verifications");
    expect(String(init?.body)).toBe("To=%2B15551234567&Channel=sms");
    expect((init?.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("AC123:token").toString("base64")}`);
  });

  it("explains rate limits and numbers that can't get texts", async () => {
    expect(await new TwilioVerifyProvider(config, fakeFetch(429, { code: 60203 }) as unknown as typeof fetch).start(PHONE)).toEqual({ error: expect.stringMatching(/Too many/) });
    expect(await new TwilioVerifyProvider(config, fakeFetch(400, { code: 60200 }) as unknown as typeof fetch).start(PHONE)).toEqual({ error: expect.stringMatching(/mobile number/) });
  });

  it("maps code checks to approved, wrong, expired and unavailable", async () => {
    const check = (status: number, body: unknown) => new TwilioVerifyProvider(config, fakeFetch(status, body) as unknown as typeof fetch).check(PHONE, "123456");
    expect(await check(200, { status: "approved" })).toBe("approved");
    expect(await check(200, { status: "pending" })).toBe("wrong_code");
    expect(await check(404, { code: 20404 })).toBe("expired");
    expect(await check(429, { code: 60202 })).toBe("expired");
    expect(await check(500, {})).toBe("unavailable");
  });

  it("lets the provider decide once every local check passes", () => {
    const pending = record({ code_hash: null });
    expect(evaluateCode({ record: pending, currentPhone: PHONE, code: "123456", secret: SECRET, userId: USER, providerChecks: true })).toBe("ready");
    expect(evaluateCode({ record: pending, currentPhone: PHONE, code: "123456", secret: SECRET, userId: USER })).toBe("not_found");
    expect(evaluateCode({ record: pending, currentPhone: "+15550000000", code: "123456", secret: SECRET, userId: USER, providerChecks: true })).toBe("phone_changed");
    expect(evaluateCode({ record: record({ code_hash: null, attempts: 5 }), currentPhone: PHONE, code: "123456", secret: SECRET, userId: USER, providerChecks: true })).toBe("too_many_attempts");
  });
});
