import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/config/brand";
import { proOnSale } from "@/lib/env";
import { MONEY_BACK_DAYS, PLAN_LIMITS, PRICES } from "@/lib/billing/plans";

export const metadata: Metadata = {
  title: "Subscription & Refund Policy",
  description: `How ${brand.name} plans, billing, cancellation and refunds work.`,
  alternates: { canonical: "/subscriptions" },
};

/*
 * Two states, so the page is always true:
 * - before launch (Pro not on sale): Arovenna is free, nothing can charge you;
 * - once Pro is on sale (PLANS_ENFORCED and Stripe set up): the plans,
 *   prices, renewal, cancellation and the 30-day money-back guarantee,
 *   matching the checkout.
 * Have the Pro wording reviewed before launch (docs/launch/legal-launch-readiness.md).
 */
export default function SubscriptionsPage() {
  return proOnSale() ? <ProPolicy /> : <BeforeLaunch />;
}

function ProPolicy() {
  const { legal } = brand;
  return (
    <>
      <h1 className="text-[32px] font-bold leading-tight sm:text-[36px]">Subscription &amp; Refund Policy</h1>
      <p className="text-muted">Last updated: {legal.lastUpdated}</p>

      <h2>Free and Pro</h2>
      <p>
        {brand.name} Free costs nothing and covers everything you do yourself: goals, plans, your mountain, in-app check-ins, health
        tracking, manual money tracking, the advisor ({PLAN_LIMITS.free.advisorPerDay} messages a day) and{" "}
        {PLAN_LIMITS.free.checkInsPerDay} check-ins a day from the advisor by push notification and email. {brand.name} Pro adds what{" "}
        {brand.name} does for you: the advisor up to {PLAN_LIMITS.pro.advisorPerDay} messages a day, AI daily plans, insights and weekly
        reviews, up to {PLAN_LIMITS.pro.checkInsPerDay} check-ins a day, texting with the advisor (up to {PLAN_LIMITS.pro.textsPerMonth} texts a month, counted both ways), and linking up to{" "}
        {PLAN_LIMITS.pro.banks} banks.
      </p>

      <h2>Price and renewal</h2>
      <p>
        Pro costs {PRICES.month.label} a month or {PRICES.year.label} a year (US dollars; taxes are added where required and shown at
        checkout). It renews automatically at the end of each period until you cancel. There is no free trial.
      </p>

      <h2>Cancelling</h2>
      <p>
        Cancel any time in the app under Settings, Plan and usage (web purchases), or in your App Store or Google Play subscriptions.
        Pro stays on until the end of the period you paid for and does not renew. Your data stays yours on Free.
      </p>

      <h2>30-day money-back guarantee</h2>
      <p>
        If Pro isn&apos;t for you, ask within {MONEY_BACK_DAYS} days of your first purchase and we refund it in full. On the web, use
        &ldquo;Get my money back&rdquo; under Plan and usage, or email us. For Google Play purchases, email us. Purchases made in the
        iPhone app are billed by Apple, and only Apple can refund them: request a refund at reportaproblem.apple.com. The guarantee
        applies once per person. It does not limit any right to withdraw or refund you have under local law.
      </p>

      <h2>Questions</h2>
      <p>
        Contact <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>. See also our <Link href="/terms">Terms of Service</Link>.
      </p>
    </>
  );
}

function BeforeLaunch() {
  const { legal } = brand;
  return (
    <>
      <h1 className="text-[32px] font-bold leading-tight sm:text-[36px]">Subscription &amp; Refund Policy</h1>
      <p className="text-muted">Last updated: {legal.lastUpdated}</p>

      <h2>{brand.name} is currently free</h2>
      <p>
        You can create an account and use {brand.name} without paying. We do not currently offer paid plans, we do not run free trials that
        turn into paid subscriptions, and we never ask for payment card details. Nothing in the app will charge you.
      </p>

      <h2>If we introduce paid plans</h2>
      <p>Before anyone can buy a paid plan, we will update this page and show the same information at the point of purchase, including:</p>
      <ul>
        <li>which features stay free and which are paid;</li>
        <li>the price, including taxes where required, and whether billing is monthly or yearly;</li>
        <li>whether and when the plan renews automatically, and how we remind you before a renewal;</li>
        <li>how to cancel, which will be as easy as signing up;</li>
        <li>our refund rules, and any rights you have under local law, such as a right to withdraw;</li>
        <li>
          for purchases made through the Apple App Store or Google Play, that billing, cancellation and refunds are handled by that store
          under its own rules.
        </li>
      </ul>
      <p>
        We will not move features you already use for free behind a paywall, or start charging you, without telling you in advance and
        getting your agreement.
      </p>

      <h2>Questions</h2>
      <p>
        Contact <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>. See also our <Link href="/terms">Terms of Service</Link>.
      </p>
    </>
  );
}
