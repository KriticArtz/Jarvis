/** Marks requests from the app shell, so the web app can offer phone-only actions (health sync). */
export const SHELL_USER_AGENT = "ArovennaApp/1";

/** Paths the shell handles natively instead of loading. */
export const NATIVE_HEALTH_PATH = "/native/health";
export const NATIVE_SETTINGS_PATH = "/native/settings";

export type ShellRoute =
  | { kind: "load" }
  | { kind: "health" }
  | { kind: "settings" }
  | { kind: "external"; url: string }
  | { kind: "signed_out" }
  | { kind: "session_lost" };

/** Signed-in app pages (the ones with the tab bar). Matches the web app's navigation (src/lib/ui/navigation.ts). */
const APP_PREFIXES = ["/dashboard", "/assistant", "/plan", "/calendar", "/health", "/money", "/finances", "/progress", "/goals", "/review", "/notifications", "/settings"];

export function isAppPath(url: string, appOrigin: string): boolean {
  try {
    const u = new URL(url);
    return u.origin === appOrigin && APP_PREFIXES.some((p) => u.pathname === p || u.pathname.startsWith(`${p}/`));
  } catch {
    return false;
  }
}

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
  if (u.pathname === NATIVE_SETTINGS_PATH) return { kind: "settings" };
  // Logging out of the web app lands on the public home page.
  if (u.pathname === "/") return { kind: "signed_out" };
  if (u.pathname === "/login" || u.pathname.startsWith("/login/")) return { kind: "session_lost" };
  return { kind: "load" };
}
