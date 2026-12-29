"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { MONEY_BACK_DAYS, PLAN_FEATURES, PRICES } from "@/lib/billing/plans";
import { startCheckout } from "@/lib/actions/billing";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { askShellToSubscribe, useShell } from "./native-shell";

/**
 * Free and Pro side by side, a Monthly / Yearly switch and one gold action.
 * On the web Pro is bought through Stripe Checkout; inside the phone app,
 * through Apple or Google (store rules).
 */
export function PlanPicker({ onSale, current, earlyAccess }: { onSale: boolean; current: "free" | "pro" | "demo"; earlyAccess: boolean }) {
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shell = useShell();
  const price = PRICES[interval];

  function upgrade() {
    setError(null);
    if (shell !== "web") {
      if (!askShellToSubscribe(interval)) setError("Update the app to subscribe here.");
      return;
    }
    start(async () => {
      const res = await startCheckout(interval);
      if (res.ok && res.url) window.location.assign(res.url);
      else setError(res.error ?? "Checkout couldn't open. Please try again.");
    });
  }

  const store = shell === "ios" ? "Apple" : shell === "android" ? "Google Play" : null;

  return (
    <div className="stagger">
      <div className="mb-6 flex justify-center">
        <SegmentedControl
          aria-label="Billing period"
          className="w-[300px]"
          value={interval}
          onChange={setInterval}
          options={[
            { value: "month", label: "Monthly" },
            { value: "year", label: <>Yearly <span className="ml-1 text-[12px] font-semibold text-gold-ink">Save 33%</span></> },
          ]}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-panel bg-surface-raised p-6 shadow-card">
          <p className="text-[15px] font-semibold">Free</p>
          <p className="mt-2 text-[40px] font-semibold leading-none tracking-[-0.02em]">$0</p>
          <p className="mt-2 text-[14px] text-muted">Everything you do yourself.</p>
          <ul className="mt-5 space-y-2.5">
            {PLAN_FEATURES.free.map((f) => (
              <li key={f} className="flex gap-2.5 text-[15px]">
                <Check className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /> {f}
              </li>
            ))}
          </ul>
          {current === "free" ? <p className="mt-6 text-[14px] font-medium text-muted">Your plan{earlyAccess ? " (every feature included until launch)" : ""}</p> : null}
        </section>

        <section className={cn("relative rounded-panel bg-surface-raised p-6 shadow-card ring-1 ring-gold/50")}>
          <p className="text-[15px] font-semibold">
            Pro <span className="ml-1 text-[13px] font-medium text-gold-ink">Everything Arovenna does for you</span>
          </p>
          <p className="mt-2 flex items-baseline gap-1.5" aria-live="polite">
            <span className="text-[40px] font-semibold leading-none tracking-[-0.02em]">{price.label}</span>
            <span className="text-[15px] text-muted">/ {price.per}</span>
          </p>
          <p className="mt-2 text-[14px] text-muted">
            {interval === "year" ? `That's ${PRICES.year.perMonthLabel} a month` : "Billed monthly"} · {MONEY_BACK_DAYS}-day money-back guarantee
          </p>
          <ul className="mt-5 space-y-2.5">
            {PLAN_FEATURES.pro.map((f) => (
              <li key={f} className="flex gap-2.5 text-[15px]">
                <Check className="mt-0.5 size-4 shrink-0 text-gold-ink" aria-hidden /> {f}
              </li>
            ))}
          </ul>
          <div className="mt-6">
            {current === "pro" ? (
              <p className="text-[14px] font-medium text-gold-ink">Your plan</p>
            ) : current === "demo" ? (
              <p className="text-[14px] text-muted">The demo shows Pro. Create your own account to choose a plan.</p>
            ) : onSale || shell !== "web" ? (
              <Button variant="gold" size="lg" className="w-full" onClick={upgrade} disabled={pending}>
                {pending ? "Opening checkout…" : store ? `Subscribe with ${store}` : `Upgrade to Pro`}
              </Button>
            ) : (
              <>
                <Button variant="gold" size="lg" className="w-full" disabled>
                  Upgrade to Pro
                </Button>
                <p className="mt-2 text-[13.5px] text-muted">Pro opens at launch. Nothing can be charged before then.</p>
              </>
            )}
            {error ? (
              <p role="alert" className="mt-2 text-[14px] text-danger">
                {error}
              </p>
            ) : null}
          </div>
        </section>
      </div>

      <p className="mx-auto mt-6 max-w-[560px] text-center text-[13.5px] leading-relaxed text-muted">
        No free trial. Instead, if Pro isn&apos;t for you, ask for a full refund within {MONEY_BACK_DAYS} days of buying on the web or Google Play. Cancel any time; Pro runs to the end of the period you paid for.
        {shell === "ios" ? " Purchases in the iPhone app are refunded by Apple (reportaproblem.apple.com)." : ""}
      </p>
    </div>
  );
}
