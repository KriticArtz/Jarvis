/*
 * The iOS / Android app shows this web app in a web view and adds native
 * parts (tab bar, notifications, Face ID, share sheet, health sync). This is
 * the web side of that bridge. Messages are plain JSON; the phone side is
 * mobile/src/shell/bridge.ts. Keep the two in step.
 */

/** Set in the user agent by the app shell (mobile/src/shell/routes.ts). */
export const SHELL_MARK = "ArovennaApp/";

export type PushState = "on" | "off" | "blocked" | "unavailable";

export interface ShellTab {
  key: string;
  label: string;
  href: string;
  active: boolean;
}

/** Web → phone. */
export type ToShell =
  | { type: "nav"; tabs: ShellTab[]; more: ShellTab[] }
  | { type: "share"; title?: string; text: string; url?: string }
  | { type: "push:get" }
  | { type: "push:enable" }
  | { type: "push:disable" }
  | { type: "push:test" };

/** Phone → web. */
export type FromShell = { type: "navigate"; href: string } | { type: "push:status"; state: PushState; message?: string };

export const SHELL_EVENT = "arovenna:native";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

export function inShell(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent.includes(SHELL_MARK);
}

export function postToShell(message: ToShell): boolean {
  if (typeof window === "undefined" || !window.ReactNativeWebView) return false;
  window.ReactNativeWebView.postMessage(JSON.stringify(message));
  return true;
}

export function onShellMessage(handler: (message: FromShell) => void): () => void {
  const listener = (e: Event) => {
    const detail = (e as CustomEvent<unknown>).detail;
    if (detail && typeof detail === "object" && typeof (detail as { type?: unknown }).type === "string") handler(detail as FromShell);
  };
  window.addEventListener(SHELL_EVENT, listener);
  return () => window.removeEventListener(SHELL_EVENT, listener);
}
