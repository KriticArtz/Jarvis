import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));
const auth = vi.fn();
vi.mock("@/lib/integrations/native-auth", async (orig) => ({
  ...(await orig<typeof import("@/lib/integrations/native-auth")>()),
  authenticateNativeRequest: () => auth(),
}));
const getUserById = vi.fn();
const generateLink = vi.fn();
let admin: unknown = { auth: { admin: { getUserById: (...a: unknown[]) => getUserById(...a), generateLink: (...a: unknown[]) => generateLink(...a) } } };
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));

const { POST } = await import("./route");
const req = (body: unknown) => new NextRequest("https://app.test/api/native/web-session", { method: "POST", body: JSON.stringify(body) });

describe("POST /api/native/web-session", () => {
  beforeEach(() => {
    auth.mockReset();
    getUserById.mockReset().mockResolvedValue({ data: { user: { email: "a@example.com" } }, error: null });
    generateLink.mockReset().mockResolvedValue({ data: { properties: { hashed_token: "hash123" } }, error: null });
    admin = { auth: { admin: { getUserById: (...a: unknown[]) => getUserById(...a), generateLink: (...a: unknown[]) => generateLink(...a) } } };
  });

  it("refuses a request without a valid native session", async () => {
    auth.mockResolvedValue(null);
    expect((await POST(req({}))).status).toBe(401);
    expect(generateLink).not.toHaveBeenCalled();
  });

  it("returns a one-time callback path on this site for the token's own user", async () => {
    auth.mockResolvedValue({ userId: "u1" });
    const res = await POST(req({ next: "/health" }));
    expect(res.status).toBe(200);
    expect(getUserById).toHaveBeenCalledWith("u1");
    expect(generateLink).toHaveBeenCalledWith({ type: "magiclink", email: "a@example.com" });
    const { path } = await res.json();
    expect(path).toBe("/auth/callback?token_hash=hash123&type=magiclink&next=%2Fhealth");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("never redirects off-site", async () => {
    auth.mockResolvedValue({ userId: "u1" });
    const { path } = await (await POST(req({ next: "//evil.example" }))).json();
    expect(path).toContain("next=%2Fdashboard");
  });

  it("reports a server without the service key", async () => {
    auth.mockResolvedValue({ userId: "u1" });
    admin = null;
    expect((await POST(req({}))).status).toBe(503);
  });
});
