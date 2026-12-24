"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/ui/sheet";
import { SaveClimb } from "./save-climb";

/** For guests: their plan lives only on this device until they save it with an email. */
export function GuestBanner({ isGuest }: { isGuest: boolean }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  // Once saved, closing the sheet refreshes the page, and this banner goes away.
  const close = () => {
    setOpen(false);
    router.refresh();
  };
  // Always mounted by the layout, so the sheet (and its "saved" message) survives the session turning into a real account.
  if (!isGuest && !open) return null;
  return (
    <div className={isGuest ? "sticky top-0 z-40 border-b border-gold/40 bg-surface/90 backdrop-blur-xl" : "contents"}>
      <div hidden={!isGuest} className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2 text-[13px]">
        <p className="min-w-0 truncate text-muted">
          <span className="font-semibold text-foreground">You&apos;re climbing as a guest.</span>
          <span className="hidden sm:inline"> Save your account so your plan isn&apos;t lost.</span>
        </p>
        <button type="button" onClick={() => setOpen(true)} className="shrink-0 rounded-full bg-accent px-3 py-1.5 font-semibold text-accent-foreground transition-all hover:bg-accent-hover active:scale-95">
          Save my account
        </button>
      </div>
      <Sheet open={open} onClose={close} title="Save your climb" description="Your goals, plan and progress become your account, so you can open them on any device.">
        <div className="pb-2">
          <SaveClimb compact />
        </div>
      </Sheet>
    </div>
  );
}
