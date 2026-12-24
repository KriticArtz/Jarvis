/** Marks requests from the app shell, so the web app can offer phone-only actions (health sync). */
export const SHELL_USER_AGENT = "ArovennaApp/1";

/** Paths the shell handles natively instead of loading. */
export const NATIVE_HEALTH_PATH = "/native/health";

export type ShellRoute = { kind: "load" } | { kind: "health" } | { kind: "external"; url: string } | { kind: "signed_out" } | { kind: "session_lost" };

/**
 * Decide what the shell does with a URL the web view is about to show.
 * Pure, so it can be tested without a device.
 */
export function routeFor(url: string, appOrigin: string): ShellRoute {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { kind: "load" };
  }
  if (u.protocol === "about:" || u.protocol === "data:") return { kind: "load" };
  if (u.origin !== appOrigin) return { kind: "external", url };
  if (u.pathname === NATIVE_HEALTH_PATH) return { kind: "health" };
  // Logging out of the web app lands on the public home page.
  if (u.pathname === "/") return { kind: "signed_out" };
  if (u.pathname === "/login" || u.pathname.startsWith("/login/")) return { kind: "session_lost" };
  return { kind: "load" };
}
