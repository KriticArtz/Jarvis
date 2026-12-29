import type { Metadata } from "next";
import Link from "next/link";
import { requireOnboardedUser } from "@/lib/auth";
import { proOnSale } from "@/lib/env";
import { getEntitlement } from "@/lib/billing/entitlement";
import { PageHeader } from "@/components/ui/card";
import { PlanPicker } from "@/components/billing/plan-picker";

export const metadata: Metadata = { title: "Upgrade to Pro" };

/** The upgrade screen: Free and Pro, monthly or yearly, one gold action. */
export default async function UpgradePage({ searchParams }: PageProps<"/upgrade">) {
  const { supabase, userId, isDemo, isGuest } = await requireOnboardedUser();
  const [ent, params] = await Promise.all([getEntitlement(supabase, userId, isDemo ? "demo" : isGuest ? "guest" : "user"), searchParams]);
  return (
    <div className="mx-auto max-w-[860px]">
      <PageHeader
        title={
          <>
            Let Arovenna <em>do more</em> for you.
          </>
        }
        subtitle="Free covers everything you do yourself. Pro adds what Arovenna does for you."
      />
      {params.checkout === "cancelled" ? <p className="mb-5 rounded-tile bg-surface-2/70 px-4 py-3 text-[15px]">Checkout was cancelled. Nothing was charged.</p> : null}
      {isGuest ? (
        <p className="mb-5 rounded-tile bg-surface-2/70 px-4 py-3 text-[15px]">Save your account first (Save my account, at the top of the page). Then you can choose a plan.</p>
      ) : null}
      <PlanPicker onSale={proOnSale() && !isGuest} current={ent.plan} earlyAccess={ent.earlyAccess} />
      <p className="mt-8 text-center text-[14px]">
        <Link href="/billing" className="font-medium text-accent hover:underline">
          Plan and usage
        </Link>
        <span className="mx-2 text-muted">·</span>
        <Link href="/subscriptions" className="font-medium text-accent hover:underline">
          Subscription and refund policy
        </Link>
      </p>
    </div>
  );
}
