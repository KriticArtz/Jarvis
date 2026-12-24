import { describe, expect, it } from "vitest";
import { activeNav, MOBILE_TABS, NAV } from "./navigation";

describe("primary navigation", () => {
  it("has Home, the Advisor and the four life areas, in order", () => {
    expect(NAV.map((n) => n.label)).toEqual(["Home", "Advisor", "Life", "Health", "Finances", "Progress"]);
  });

  it("maps every existing route to its destination", () => {
    expect(activeNav("/dashboard")).toBe("today");
    expect(activeNav("/plan")).toBe("plan");
    expect(activeNav("/plan/tasks")).toBe("plan");
    expect(activeNav("/calendar")).toBe("plan");
    expect(activeNav("/assistant")).toBe("advisor");
    expect(activeNav("/goals")).toBe("progress");
    expect(activeNav("/goals/0b6f2c1e-1111-4a2b-9c3d-123456789abc")).toBe("progress");
    expect(activeNav("/health")).toBe("health");
    expect(activeNav("/finances")).toBe("finances");
    expect(activeNav("/money/transactions")).toBe("finances");
    expect(activeNav("/review")).toBe("progress");
    expect(activeNav("/progress")).toBe("progress");
    expect(activeNav("/settings")).toBe("settings");
    expect(activeNav("/notifications")).toBe("notifications");
    expect(activeNav("/progress/milestones")).toBe("progress");
  });

  it("keeps the phone tab bar to destinations that exist", () => {
    for (const k of MOBILE_TABS) expect(NAV.some((n) => n.key === k)).toBe(true);
  });

  it("doesn't match look-alike paths or public pages", () => {
    expect(activeNav("/goalsx")).toBeNull();
    expect(activeNav("/")).toBeNull();
    expect(activeNav("/login")).toBeNull();
  });
});
