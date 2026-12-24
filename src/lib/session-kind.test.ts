import { describe, expect, it } from "vitest";
import { sessionKind } from "./session-kind";

describe("sessionKind", () => {
  it("tells a real account, the demo and a guest apart", () => {
    expect(sessionKind({ is_anonymous: false })).toBe("user");
    expect(sessionKind(null)).toBe("user");
    expect(sessionKind({ is_anonymous: true, user_metadata: { demo: true } })).toBe("demo");
    expect(sessionKind({ is_anonymous: true })).toBe("demo");
    expect(sessionKind({ is_anonymous: true, user_metadata: { guest: true } })).toBe("guest");
  });

  it("treats a saved guest (no longer anonymous) as a real account", () => {
    expect(sessionKind({ is_anonymous: false, user_metadata: { guest: true } })).toBe("user");
  });
});
