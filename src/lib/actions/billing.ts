"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { proOnSale, stripeConfig } from "@/lib/env";
import { siteOrigin } from "@/lib/origin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEntitlement } from "@/lib/billing/entitlement";
import { createCheckout, createPortal, refundWithinGuarantee } from "@/lib/billing/stripe";
import { logError } from "@/lib/observability/log";
import { NOT_SIGNED_IN, SAVE_ACCOUNT_FIRST, type ActionResult } from "./result";

const NOT_ON_SALE = "Pro isn't on sale yet. It opens at launch, and nothing is charged before then.";

/** Start a Stripe Checkout for Pro. Returns the page to send the person to. */
export async function startCheckout(interval: "month" | "year"): Promise<ActionResult & { url?: string }> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  if (session.isDemo) return { ok: false, error: "The demo can't buy Pro. Create your own account to upgrade." };
  if (session.isGuest) return SAVE_ACCOUNT_FIRST;
  if (!z.enum(["month", "year"]).safeParse(interval).success) return { ok: false, error: "Choose monthly or yearly." };
  const admin = createAdminClient();
  if (!proOnSale() || !admin) return { ok: false, error: NOT_ON_SALE };
  const ent = await getEntitlement(session.supabase, session.userId, "user");
  if (ent.plan === "pro") return { ok: false, error: "You already have Pro." };
  const { data } = await session.supabase.auth.getUser();
  try {
    const url = await createCheckout(admin, { userId: session.userId, email: data.user?.email ?? null, interval, origin: await siteOrigin() });
    return { ok: true, url };
  } catch (err) {
    logError("billing", "checkout failed", { message: (err as Error).message });
    return { ok: false, error: "Checkout couldn't open just now. Please try again in a moment." };
  }
}

/** Stripe's billing page: card, invoices, switch monthly/yearly, cancel. */
export async function openBillingPortal(): Promise<ActionResult & { url?: string }> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  const ent = await getEntitlement(session.supabase, session.userId, "user");
  const customer = ent.history.find((s) => s.source === "stripe" && s.provider_customer_id);
  if (!customer?.provider_customer_id || !stripeConfig()) return { ok: false, error: "There's no web subscription to manage." };
  try {
    return { ok: true, url: await createPortal(customer.provider_customer_id, `${await siteOrigin()}/billing`) };
  } catch (err) {
    logError("billing", "portal failed", { message: (err as Error).message });
    return { ok: false, error: "The billing page couldn't open just now. Please try again in a moment." };
  }
}

/** The 30-day money-back guarantee (web purchases). */
export async function requestRefund(): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return NOT_SIGNED_IN;
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Refunds aren't available right now. Email us and we'll sort it out." };
  const res = await refundWithinGuarantee(admin, session.userId);
  revalidatePath("/billing");
  if (res.ok) return { ok: true, message: "Refunded. Your money is on its way back (usually 5 to 10 days), and you're back on Free." };
  if (res.reason === "already_used") return { ok: false, error: "The money-back guarantee has already been used on this account." };
  if (res.reason === "not_eligible") return { ok: false, error: "This subscription is past its first 30 days, so it isn't covered by the guarantee." };
  return { ok: false, error: "The refund didn't go through. Please try again, or email us and we'll handle it." };
}
