import { describe, expect, it } from "vitest";
import { injectToWeb, parseFromWeb } from "./bridge";

const tab = (key: string, href: string) => ({ key, label: key, href, active: false });

describe("parseFromWeb", () => {
  it("accepts the tab bar from the web app", () => {
    const m = parseFromWeb(JSON.stringify({ type: "nav", tabs: [tab("today", "/dashboard")], more: [tab("settings", "/settings")] }));
    expect(m).toEqual({ type: "nav", tabs: [tab("today", "/dashboard")], more: [tab("settings", "/settings")] });
  });

  it("refuses tabs that point off the site", () => {
    expect(parseFromWeb(JSON.stringify({ type: "nav", tabs: [tab("x", "https://evil.example")], more: [] }))).toBeNull();
    expect(parseFromWeb(JSON.stringify({ type: "nav", tabs: [tab("x", "//evil.example")], more: [] }))).toBeNull();
  });

  it("accepts a share with an https link only", () => {
    expect(parseFromWeb(JSON.stringify({ type: "share", text: "Hi", url: "https://www.arovenna.com" }))).toEqual({ type: "share", text: "Hi", url: "https://www.arovenna.com", title: undefined });
    expect(parseFromWeb(JSON.stringify({ type: "share", text: "Hi", url: "javascript:alert(1)" }))).toMatchObject({ url: undefined });
    expect(parseFromWeb(JSON.stringify({ type: "share", text: "" }))).toBeNull();
  });

  it("accepts the plan purchase requests from /upgrade and /billing", () => {
    expect(parseFromWeb(JSON.stringify({ type: "arovenna:subscribe", interval: "year" }))).toEqual({ type: "arovenna:subscribe", interval: "year" });
    expect(parseFromWeb(JSON.stringify({ type: "arovenna:subscribe", interval: "lifetime" }))).toBeNull();
    expect(parseFromWeb(JSON.stringify({ type: "arovenna:manage-subscription" }))).toEqual({ type: "arovenna:manage-subscription" });
  });

  it("ignores junk and unknown messages", () => {
    expect(parseFromWeb("not json")).toBeNull();
    expect(parseFromWeb(JSON.stringify({ type: "eval", code: "1" }))).toBeNull();
    expect(parseFromWeb(JSON.stringify({ type: "push:enable" }))).toEqual({ type: "push:enable" });
  });
});

describe("injectToWeb", () => {
  it("dispatches the event the web app listens for, with the message JSON-encoded", () => {
    const js = injectToWeb({ type: "navigate", href: '/plan"</script>' });
    expect(js).toContain('"arovenna:native"');
    expect(js).toContain(JSON.stringify('/plan"</script>'));
  });
});
