"use client";

import { useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { inShell } from "@/lib/shell";

const subscribe = () => () => {};

/**
 * Inside the phone app: opens the native "This phone" settings (Face ID
 * lock, notifications, health sync). The shell intercepts /native/settings.
 * In a browser it renders nothing.
 */
export function NativeSettingsLink() {
  const shell = useSyncExternalStore(subscribe, inShell, () => false);
  if (!shell) return null;
  return (
    <a href="/native/settings" className={buttonClass("secondary", "md", "w-full")}>
      <Smartphone className="size-4 shrink-0" aria-hidden /> This phone: lock, notifications, health
    </a>
  );
}
