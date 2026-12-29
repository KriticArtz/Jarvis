"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { openBillingPortal, requestRefund } from "@/lib/actions/billing";
import { Button } from "@/components/ui/button";
import { askShellToManage, useShell } from "./native-shell";

const STORE_MANAGE = {
  app_store: { label: "Manage in the App Store", href: "https://apps.apple.com/account/subscriptions" },
  play_store: { label: "Manage in Google Play", href: "https://play.google.com/store/account/subscriptions" },
} as const;

/** Manage, cancel or refund, depending on where Pro was bought. */
export function BillingActions({ source, refundable }: { source: "stripe" | "app_store" | "play_store" | "manual"; refundable: boolean }) {
  const router = useRouter();
  const shell = useShell();
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  if (source === "manual") return null;

  if (source !== "stripe") {
    const s = STORE_MANAGE[source];
    return shell !== "web" ? (
      <Button variant="secondary" onClick={() => askShellToManage()}>
        {s.label}
      </Button>
    ) : (
      <a href={s.href} target="_blank" rel="noreferrer" className="text-[15px] font-medium text-accent hover:underline">
        {s.label}
      </a>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await openBillingPortal();
              if (res.ok && res.url) window.location.assign(res.url);
              else setNote({ ok: false, text: res.error ?? "Please try again." });
            })
          }
        >
          Manage billing or cancel
        </Button>
        {refundable && !confirming ? (
          <Button variant="ghost" onClick={() => setConfirming(true)}>
            Get my money back
          </Button>
        ) : null}
      </div>
      {confirming ? (
        <div className="rounded-tile bg-surface-2/70 p-4">
          <p className="text-[15px]">Refund everything you paid and end Pro now? You&apos;ll go back to Free and keep all your data.</p>
          <div className="mt-3 flex gap-3">
            <Button
              variant="danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await requestRefund();
                  setConfirming(false);
                  setNote({ ok: res.ok, text: (res.ok ? res.message : res.error) ?? "" });
                  router.refresh();
                })
              }
            >
              {pending ? "Refunding…" : "Yes, refund me"}
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Keep Pro
            </Button>
          </div>
        </div>
      ) : null}
      {note ? (
        <p role="status" className={note.ok ? "text-[14px] text-success" : "text-[14px] text-danger"}>
          {note.text}
        </p>
      ) : null}
    </div>
  );
}
