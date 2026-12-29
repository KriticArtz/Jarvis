import { describe, expect, it } from "vitest";
import { BODY_MAX, checkInPrompt, fitCopy } from "./ai-copy";

const facts = { kind: "morning_checkin" as const, persona: { name: "Nova", personality: "tough_love" as const }, name: "Derick", weekday: "Tuesday", nextStep: "Run 3 km", planned: 3, completed: 0, goals: ["Run a half marathon"] };

describe("advisor-written check-in pushes", () => {
  it("gives the model only the person's real facts, in their advisor's voice", () => {
    const p = checkInPrompt(facts);
    expect(p).toContain("You are Nova");
    expect(p).toContain('"Run 3 km"');
    expect(p).toContain('"Run a half marathon"');
    expect(p).toContain("direct and challenging");
    expect(p).toContain("Never invent numbers");
    expect(checkInPrompt({ ...facts, kind: "evening_checkin", completed: 2 })).toContain("finished 2 of 3");
  });

  it("uses the model's copy only when it fits a notification", () => {
    expect(fitCopy({ title: " Your  step ", body: "Lace up. 3 km, then the day is yours." })).toEqual({ title: "Your step", body: "Lace up. 3 km, then the day is yours." });
    expect(fitCopy({ title: "", body: "x" })).toBeNull();
    expect(fitCopy({ title: "ok", body: "x".repeat(BODY_MAX + 1) })).toBeNull();
    expect(fitCopy(null)).toBeNull();
  });
});
