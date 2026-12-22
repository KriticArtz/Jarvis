import { describe, expect, it } from "vitest";
import { integrationCatalog } from "./catalog";

const none = { google: false, plaid: false, openai: false, twilio: false, resend: false };

describe("integrationCatalog", () => {
  it("marks built integrations as needing setup when the server has no keys", () => {
    const c = integrationCatalog(none);
    expect(c.find((i) => i.key === "google_calendar")?.availability).toBe("setup_required");
    expect(c.find((i) => i.key === "plaid")?.availability).toBe("setup_required");
    expect(c.find((i) => i.key === "openai")?.availability).toBe("setup_required");
  });

  it("lets the user connect what the server is configured for", () => {
    const c = integrationCatalog({ ...none, google: true, plaid: true });
    expect(c.find((i) => i.key === "google_calendar")?.availability).toBe("available");
    expect(c.find((i) => i.key === "plaid")?.availability).toBe("available");
  });

  it("never claims anything is connected, and keeps planned ones as coming soon", () => {
    const c = integrationCatalog({ google: true, plaid: true, openai: true, twilio: true, resend: true });
    expect(c.every((i) => ["available", "setup_required", "coming_soon", "via"].includes(i.availability))).toBe(true);
    expect(c.filter((i) => i.availability === "coming_soon").map((i) => i.key)).toEqual(expect.arrayContaining(["outlook_calendar", "push", "fitbit"]));
  });

  it("covers every area", () => {
    expect(new Set(integrationCatalog(none).map((i) => i.area))).toEqual(new Set(["calendar", "health", "banking", "ai", "notifications"]));
  });
});
