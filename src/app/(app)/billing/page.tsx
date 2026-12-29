import type { Metadata } from "next";
import Link from "next/link";
import { requireOnboardedUser } from "@/lib/auth";
import { getEntitlement } from "@/lib/billing/entitlement";
import { getUsage } from "@/lib/billing/gate";
import { MONEY_BACK_DAYS, PRICES, withinMoneyBack } from "@/lib/billing/plans";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { UsageMeter } from "@/components/billing/usage-meter";
import { BillingActions } from "@/components/billing/billing-actions";

export const metadata: Metadata = { title: "Plan and usage" };

const SOURCE = { stripe: "the web", app_store: "the App Store", play_store: "Google Play", manual: "Arovenna" } as const;

/** Plan and usage: the current plan, the usage meter, and how to manage, cancel or get a refund. */
export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const { supabase, userId, profile, isDemo, isGuest } = await requireOnboardedUser();
  const kind = isDemo ? "demo" : isGuest ? "guest" : "user";
  const [ent, params] = await Promise.all([getEntitlement(supabase, userId, kind), searchParams]);
  const usage = await getUsage(supabase, userId, kind, ent.tier);
  const sub = ent.subscription;
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: profile.timezone || "UTC", month: "long", day: "numeric", year: "numeric" }) : null);
  const refundable = sub?.source === "stripe" && !ent.history.some((h) => h.refunded_at) && withinMoneyBack(sub.started_at) && ent.history.filter((h) => h.source === "stripe").length === 1;

  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader
        title={
          <>
            Plan and <em>usage</em>
          </>
        }
      />
      {params.checkout === "done" ? (
        <p role="status" className="mb-5 rounded-tile bg-success-soft px-4 py-3 text-[15px]">
          {sub ? "Welcome to Pro. Everything's unlocked." : "Thanks! Your payment is being confirmed; this page updates in a moment."}
        </p>
      ) : null}

      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader
            title={ent.plan === "pro" ? "Pro" : ent.plan === "demo" ? "Demo" : "Free"}
            action={ent.plan === "pro" ? <Badge tone="accent">{sub?.status === "past_due" ? "Payment issue" : sub?.cancel_at_period_end ? "Ends soon" : "Active"}</Badge> : ent.earlyAccess && ent.plan === "free" ? <Badge tone="success">Early access</Badge> : null}
            subtitle={
              ent.plan === "pro" && sub
                ? `${sub.interval ? `${PRICES[sub.interval].label} a ${sub.interval}, ` : ""}bought on ${SOURCE[sub.source]}.`
                : ent.plan === "demo"
                  ? "The demo shows Pro's features with sample data."
                  : ent.earlyAccess
                    ? "Every feature is included until launch. When plans start, you'll hear from us first."
                    : "Everything you do yourself, free."
            }
          />
          {ent.plan === "pro" && sub ? (
            <>
              <p className="mb-4 text-[15px] text-muted">
                {sub.status === "past_due"
                  ? "Your last payment didn't go through. Pro stays on while it's retried; update your payment method to keep it."
                  : sub.cancel_at_period_end
                    ? `Pro ends on ${when(sub.current_period_end)} and won't renew.`
                    : sub.current_period_end
                      ? `Renews on ${when(sub.current_period_end)}.`
                      : null}
                {refundable ? ` Within ${MONEY_BACK_DAYS} days of buying, you can get all your money back.` : ""}
              </p>
              <BillingActions source={sub.source} refundable={refundable} />
            </>
          ) : ent.plan === "free" ? (
            <Link href="/upgrade" className={buttonClass("gold", "md")}>
              See Pro
            </Link>
          ) : null}
        </Card>

        <Card>
          <CardHeader title="Usage" subtitle={ent.tier === "pro" && ent.plan !== "pro" ? "Shown against Pro's limits while every feature is included." : undefined} />
          <UsageMeter tier={ent.tier} usage={usage} />
        </Card>

        <p className="px-1 text-[13.5px] text-muted">
          <Link href="/subscriptions" className="font-medium text-accent hover:underline">
            Subscription and refund policy
          </Link>
        </p>
      </div>
    </div>
  );
}
