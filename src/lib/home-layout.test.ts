import { describe, expect, it } from "vitest";
import { homeLayoutSchema, readHomeLayout, shows } from "./home-layout";

describe("home layout", () => {
  it("defaults to showing everything", () => {
    const l = readHomeLayout(null);
    expect(l).toEqual({ hidden: [], tabs_hidden: [] });
    expect(shows(l, "finances")).toBe(true);
  });

  it("ignores unknown or repeated keys from an older layout", () => {
    expect(readHomeLayout({ hidden: ["finances", "finances", "widgets", 4], tabs_hidden: ["today", "health"] })).toEqual({ hidden: ["finances"], tabs_hidden: ["health"] });
  });

  it("never lets Home or the Advisor leave the menu", () => {
    expect(homeLayoutSchema.safeParse({ hidden: [], tabs_hidden: ["today"] }).success).toBe(false);
    expect(homeLayoutSchema.safeParse({ hidden: [], tabs_hidden: ["advisor"] }).success).toBe(false);
  });
});
