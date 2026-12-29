"use client";

import { useState } from "react";
import { Share } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { postToShell } from "@/lib/shell";

/**
 * Share something the user is proud of. In the phone app this opens the
 * native share sheet; in a browser, the system share dialog where there is
 * one, otherwise it copies the text.
 */
export function ShareButton({ text, title = "Arovenna", url = "https://www.arovenna.com", label = "Share", className }: { text: string; title?: string; url?: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    if (postToShell({ type: "share", title, text, url })) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
      } catch {
        // Closed the dialog: nothing to do.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: nothing else to try.
    }
  }

  return (
    <button type="button" onClick={() => void share()} className={buttonClass("ghost", "sm", className)}>
      <Share className="size-4" aria-hidden /> {copied ? "Copied" : label}
    </button>
  );
}
