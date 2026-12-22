"use client";

import { useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** Set by the iOS / Android app shell (mobile/src/shell/routes.ts). */
const SHELL_MARK = "ArovennaApp/";
const subscribe = () => () => {};

/**
 * Inside the phone app, health sync is native: this opens it (the shell
 * intercepts /native/health). In a browser it renders nothing.
 */
export function NativeHealthLink() {
  const inShell = useSyncExternalStore(subscribe, () => navigator.userAgent.includes(SHELL_MARK), () => false);
  if (!inShell) return null;
  return (
    <a href="/native/health" className={buttonClass("primary", "md", "mb-5 w-full")}>
      <Smartphone className="size-4" aria-hidden /> Health sync on this phone
    </a>
  );
}
