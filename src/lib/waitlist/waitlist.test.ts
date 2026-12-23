import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";
import { earlyAccessSchema, EARLY_ACCESS_ERRORS } from "./shared";
import { clientIp, hashIp, sanitizeSearch } from "./server";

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
