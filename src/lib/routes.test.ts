import { describe, expect, it } from "vitest";
import { isPublicPath } from "./routes";

describe("isPublicPath", () => {
  it("lets the phone app's bearer-token endpoints through the session check", () => {
    // The routes authenticate the Bearer token themselves; the proxy must not 401 them for lacking a cookie.
    expect(isPublicPath("/api/native/web-session")).toBe(true);
    expect(isPublicPath("/api/integrations/fitness/sync")).toBe(true);
    expect(isPublicPath("/api/push/devices")).toBe(true);
    expect(isPublicPath("/api/integrations/apple-calendar/sync")).toBe(true);
    expect(isPublicPath("/push-sw.js")).toBe(true);
  });

  it("keeps the signed-in app and other APIs behind a session", () => {
    expect(isPublicPath("/dashboard")).toBe(false);
    expect(isPublicPath("/api/chat")).toBe(false);
    expect(isPublicPath("/api/nativeish")).toBe(false);
  });
});
