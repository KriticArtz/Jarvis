"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Landmark, RefreshCw } from "lucide-react";
import { connectInstitution, createLinkToken, finishReconnect } from "@/lib/actions/money";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/**
 * Plaid Link, loaded on demand from Plaid's CDN. The browser only ever sees
 * a short-lived link token and Link's one-time public token; the access
 * token is created and kept on the server. Bank credentials are entered in
 * Plaid's own window and never reach this app.
 */

const LINK_SCRIPT = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";

interface PlaidHandler {
  open: () => void;
  destroy: () => void;
}
declare global {
  interface Window {
    Plaid?: { create: (config: { token: string; onSuccess: (publicToken: string) => void; onExit: (err: unknown) => void }) => PlaidHandler };
  }
}

let loading: Promise<void> | null = null;
function loadPlaid(): Promise<void> {
  if (window.Plaid) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = LINK_SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Plaid Link failed to load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Bank linking is a Pro feature (plan checks live with Free and Pro plans). */
export function ProBadge({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border border-gold/50 bg-gold-soft px-2 py-px text-[11px] font-semibold uppercase tracking-[0.08em] text-gold-ink ${className ?? ""}`}>
      Pro
    </span>
  );
}

export function ConnectBankButton({
  reconnectId,
  configured,
  variant = "primary",
  label,
  pro = false,
}: {
  /** Reconnect (Plaid update mode) an existing connection. */
  reconnectId?: string;
  /** Bank connections are set up on this server. */
  configured: boolean;
  variant?: "primary" | "secondary";
  label?: string;
  /** Show the Pro badge (linking a bank is part of Pro). */
  pro?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [opening, setOpening] = useState(false);
  const busy = pending || opening;

  async function open() {
    if (!configured) {
      toast({ title: "Bank linking is coming soon with Pro", description: "Until then, import a CSV from your bank or add accounts by hand. Everything else works the same.", tone: "neutral" });
      return;
    }
    setOpening(true);
    try {
      const res = await createLinkToken(reconnectId);
      if (!res.ok || !res.linkToken) {
        toast({ title: "Couldn't start the connection", description: res.error, tone: "danger" });
        return;
      }
      await loadPlaid();
      const handler = window.Plaid!.create({
        token: res.linkToken,
        onSuccess: (publicToken) =>
          start(async () => {
            const done = reconnectId ? await finishReconnect(reconnectId) : await connectInstitution(publicToken);
            toast({ title: done.ok ? (reconnectId ? "Reconnected" : "Connected") : "That didn't finish", description: done.ok ? done.message : done.error, tone: done.ok ? "success" : "danger" });
            handler.destroy();
            router.refresh();
          }),
        onExit: () => handler.destroy(),
      });
      handler.open();
    } catch {
      toast({ title: "Couldn't open Plaid", description: "Check your connection and try again. Nothing was changed.", tone: "danger" });
    } finally {
      setOpening(false);
    }
  }

  return (
    <Button variant={variant} onClick={() => void open()} disabled={busy}>
      {reconnectId ? <RefreshCw className="size-4" aria-hidden /> : <Landmark className="size-4" aria-hidden />}
      {busy ? "Connecting…" : (label ?? (reconnectId ? "Reconnect" : "Link your bank"))}
      {pro && !reconnectId ? <ProBadge /> : null}
    </Button>
  );
}
