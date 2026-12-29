"use client";

import { useSyncExternalStore } from "react";

/** Set by the iOS / Android app shell (mobile/src/shell/routes.ts). */
const SHELL_MARK = "ArovennaApp/";
const subscribe = () => () => {};

export type Shell = "web" | "ios" | "android";

/** Which app this page runs in. Store rules: inside the phone app, Pro is bought through Apple or Google. */
export function useShell(): Shell {
  return useSyncExternalStore(
    subscribe,
    () => {
      const ua = navigator.userAgent;
      if (!ua.includes(SHELL_MARK)) return "web";
      return /Android/i.test(ua) ? "android" : "ios";
    },
    () => "web",
  );
}

/**
 * Ask the phone app to run the store purchase (RevenueCat in the shell).
 * The shell listens for { type: "arovenna:subscribe", interval } and, once
 * the store confirms, reloads /billing; the server learns of the purchase
 * from RevenueCat's webhook, not from this message.
 */
export function askShellToSubscribe(interval: "month" | "year"): boolean {
  const rn = (window as unknown as { ReactNativeWebView?: { postMessage(msg: string): void } }).ReactNativeWebView;
  if (!rn) return false;
  rn.postMessage(JSON.stringify({ type: "arovenna:subscribe", interval }));
  return true;
}

export function askShellToManage(): boolean {
  const rn = (window as unknown as { ReactNativeWebView?: { postMessage(msg: string): void } }).ReactNativeWebView;
  if (!rn) return false;
  rn.postMessage(JSON.stringify({ type: "arovenna:manage-subscription" }));
  return true;
}
