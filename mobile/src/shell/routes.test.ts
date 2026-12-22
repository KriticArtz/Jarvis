import { describe, expect, it } from "vitest";
import { routeFor } from "./routes";

const app = "https://app.example";

describe("routeFor", () => {
  it("loads the app's own pages, including the sign-in hand-off", () => {
    expect(routeFor(`${app}/dashboard`, app)).toEqual({ kind: "load" });
    expect(routeFor(`${app}/auth/callback?token_hash=x&type=magiclink`, app)).toEqual({ kind: "load" });
  });

  it("opens health sync natively", () => {
    expect(routeFor(`${app}/native/health`, app)).toEqual({ kind: "health" });
  });

  it("sends other sites to the browser", () => {
    expect(routeFor("https://plaid.com/legal", app)).toEqual({ kind: "external", url: "https://plaid.com/legal" });
    expect(routeFor("https://app.example.evil.com/dashboard", app).kind).toBe("external");
  });

  it("treats the public home page as signed out and /login as a lost web session", () => {
    expect(routeFor(`${app}/`, app)).toEqual({ kind: "signed_out" });
    expect(routeFor(`${app}/login?next=%2Fhealth`, app)).toEqual({ kind: "session_lost" });
  });
});
