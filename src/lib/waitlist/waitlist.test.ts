import { describe, expect, it } from "vitest";
import { initials, nextMilestone, relativeTime, sourceLabel, weekChange } from "./present";
import { csvCell, toCsv } from "./csv";
import { earlyAccessSchema, EARLY_ACCESS_ERRORS } from "./shared";
import { clientIp, hashIp, sanitizeSearch, TURNSTILE_ACTION, verifyTurnstile } from "./server";

describe("early-access validation", () => {
  it("normalizes email and blank first name", () => {
    const r = earlyAccessSchema.parse({ email: "  Ann@Example.COM ", firstName: "  ", consent: true, source: "hero" });
    expect(r.email).toBe("ann@example.com");
    expect(r.firstName).toBeNull();
    expect(r.source).toBe("hero");
  });

  it("requires a valid email and explicit consent", () => {
    const bad = earlyAccessSchema.safeParse({ email: "nope", consent: true });
    expect(bad.success || bad.error.issues[0].message).toBe(EARLY_ACCESS_ERRORS.email);
    const noConsent = earlyAccessSchema.safeParse({ email: "a@b.co", consent: "true" });
    expect(noConsent.success || noConsent.error.issues[0].message).toBe(EARLY_ACCESS_ERRORS.consent);
  });

  it("falls back to 'page' for unknown sources and strips control characters", () => {
    const r = earlyAccessSchema.parse({ email: "a@b.co", firstName: "Jo\u0000e", consent: true, source: "evil" });
    expect(r.source).toBe("page");
    expect(r.firstName).toBe("Joe");
  });
});

describe("csv export", () => {
  it("neutralizes spreadsheet formulas and quotes special characters", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell(null)).toBe("");
    expect(toCsv(["a", "b"], [["1", null]])).toBe("a,b\r\n1,\r\n");
  });
});

describe("request helpers", () => {
  it("reads the client IP from proxy headers", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }))).toBe("203.0.113.5");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.7", "x-forwarded-for": "1.1.1.1" }))).toBe("198.51.100.7");
    expect(clientIp(new Headers())).toBe("unknown");
  });

  it("hashes IPs with a key so they can't be reversed or matched without it", () => {
    const a = hashIp("203.0.113.5", "secret-1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain("203");
    expect(hashIp("203.0.113.5", "secret-2")).not.toBe(a);
  });

  it("removes PostgREST filter syntax from search terms", () => {
    expect(sanitizeSearch("ann%,or(id.eq.1)")).toBe("ann  or id.eq.1");
    expect(sanitizeSearch("x".repeat(200))).toHaveLength(100);
  });
});

describe("turnstile verification", () => {
  const ok = (body: object) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;
  const check = { token: "tok", ip: "203.0.113.5", expectedHost: "www.arovenna.com" };

  async function withSecret<T>(secret: string | undefined, fn: () => Promise<T>): Promise<T> {
    const prev = process.env.TURNSTILE_SECRET_KEY;
    if (secret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = secret;
    try {
      return await fn();
    } finally {
      if (prev === undefined) delete process.env.TURNSTILE_SECRET_KEY;
      else process.env.TURNSTILE_SECRET_KEY = prev;
    }
  }

  it("is skipped when not configured", async () => {
    await withSecret(undefined, async () => expect(await verifyTurnstile({ ...check, token: null })).toBe(true));
  });

  it("requires a token, success, the form's action and this site's host", async () => {
    await withSecret("live-secret", async () => {
      expect(await verifyTurnstile({ ...check, token: null }, ok({ success: true }))).toBe(false);
      expect(await verifyTurnstile(check, ok({ success: false, "error-codes": ["invalid-input-response"] }))).toBe(false);
      expect(await verifyTurnstile(check, ok({ success: true, action: "other", hostname: "www.arovenna.com" }))).toBe(false);
      expect(await verifyTurnstile(check, ok({ success: true, action: TURNSTILE_ACTION, hostname: "evil.example" }))).toBe(false);
      expect(await verifyTurnstile(check, ok({ success: true, action: TURNSTILE_ACTION, hostname: "www.arovenna.com" }))).toBe(true);
    });
  });

  it("sends the secret, token and IP to siteverify, and fails closed on errors", async () => {
    await withSecret("live-secret", async () => {
      let sent: URLSearchParams | null = null;
      const spy = (async (_url: string, init: RequestInit) => {
        sent = init.body as URLSearchParams;
        return new Response(JSON.stringify({ success: true, action: TURNSTILE_ACTION, hostname: "www.arovenna.com" }));
      }) as unknown as typeof fetch;
      expect(await verifyTurnstile(check, spy)).toBe(true);
      expect(sent!.get("secret")).toBe("live-secret");
      expect(sent!.get("response")).toBe("tok");
      expect(sent!.get("remoteip")).toBe("203.0.113.5");
      const down = (async () => {
        throw new Error("network");
      }) as unknown as typeof fetch;
      expect(await verifyTurnstile(check, down)).toBe(false);
      expect(await verifyTurnstile(check, (async () => new Response("bad", { status: 500 })) as unknown as typeof fetch)).toBe(false);
    });
  });

  it("accepts Cloudflare's published test secret (it always reports example.com)", async () => {
    await withSecret("1x0000000000000000000000000000000AA", async () => {
      expect(await verifyTurnstile(check, ok({ success: true, hostname: "example.com" }))).toBe(true);
    });
  });
});

describe("dashboard presentation", () => {
  it("picks the next round milestone with progress from the previous one", () => {
    expect(nextMilestone(0)).toEqual({ target: 10, previous: 0, progress: 0 });
    expect(nextMilestone(1).target).toBe(10);
    expect(nextMilestone(10)).toMatchObject({ target: 25, previous: 10, progress: 0 });
    expect(nextMilestone(75).progress).toBe(0.5);
    expect(nextMilestone(100_000).target).toBe(200_000);
  });

  it("describes week-over-week change honestly", () => {
    expect(weekChange(0, 0)).toBeNull();
    expect(weekChange(3, 0)).toEqual({ direction: "up", text: "new this week" });
    expect(weekChange(6, 4)).toEqual({ direction: "up", text: "50% more than last week" });
    expect(weekChange(2, 4)).toEqual({ direction: "down", text: "50% fewer than last week" });
    expect(weekChange(4, 4)?.direction).toBe("flat");
  });

  it("formats relative times and initials", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    expect(relativeTime("2026-12-24T11:59:40Z", now)).toBe("Just now");
    expect(relativeTime("2026-12-24T11:30:00Z", now)).toBe("30 min ago");
    expect(relativeTime("2026-12-24T07:00:00Z", now)).toBe("5 h ago");
    expect(relativeTime("2026-12-23T10:00:00Z", now)).toBe("Yesterday");
    expect(relativeTime("2026-12-20T10:00:00Z", now)).toBe("4 days ago");
    expect(relativeTime("2026-11-02T10:00:00Z", now)).toBe("Nov 2");
    expect(initials("Ann Lee", "a@b.co")).toBe("AL");
    expect(initials(null, "zed@b.co")).toBe("Z");
    expect(sourceLabel("hero")).toBe("Homepage hero");
    expect(sourceLabel("other")).toBe("other");
  });
});
