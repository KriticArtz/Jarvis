import "server-only";
import type { DB } from "@/lib/data/db";
import { logInfo, logWarn } from "@/lib/observability/log";
import { candidateUserIds, changeFor, intervalFromProduct, storeSource, type RevenueCatEvent } from "./revenuecat-map";

async function existingUser(admin: DB, ids: string[]): Promise<string | null> {
  for (const id of ids) {
    const { data } = await admin.auth.admin.getUserById(id);
    if (data?.user) return id;
  }
  return null;
}

/** Apply one authenticated RevenueCat event. Throws on a failure RevenueCat should retry. */
export async function handleRevenueCatEvent(admin: DB, e: RevenueCatEvent, entitlement: string): Promise<void> {
  if (e.type === "TRANSFER") {
    // Purchases moved to another account (e.g. restored while signed in as someone else).
    const to = (e.transferred_to ?? []).find((x) => candidateUserIds({ id: "", type: "", app_user_id: x }).length);
    const from = (e.transferred_from ?? []).flatMap((x) => candidateUserIds({ id: "", type: "", app_user_id: x }));
    if (!to || !from.length || !(await existingUser(admin, [to]))) return;
    await admin.from("subscriptions").update({ user_id: to }).in("user_id", from).in("source", ["app_store", "play_store"]);
    logInfo("billing", "store subscription transferred", { to });
    return;
  }
  const source = storeSource(e.store);
  const change = changeFor(e, entitlement);
  if (!source || !change) return;
  const key = e.original_transaction_id ?? e.transaction_id;
  if (!key) return;

  const { data: existing } = await admin.from("subscriptions").select("id, user_id").eq("source", source).eq("provider_subscription_id", key).maybeSingle();
  if (existing) {
    const { error } = await admin
      .from("subscriptions")
      .update({ ...change, ...(e.product_id ? { product_id: e.product_id, interval: intervalFromProduct(e.product_id) } : {}) })
      .eq("id", existing.id);
    if (error) throw new Error(`could not update subscription: ${error.message}`);
    return;
  }
  const userId = await existingUser(admin, candidateUserIds(e));
  if (!userId) {
    logWarn("billing", "store purchase for an unknown account", { type: e.type, store: e.store });
    return;
  }
  const { error } = await admin.from("subscriptions").upsert(
    {
      user_id: userId,
      source,
      status: change.status ?? "active",
      interval: intervalFromProduct(e.product_id),
      current_period_end: change.current_period_end ?? (typeof e.expiration_at_ms === "number" ? new Date(e.expiration_at_ms).toISOString() : null),
      cancel_at_period_end: change.cancel_at_period_end ?? false,
      provider_customer_id: e.app_user_id ?? null,
      provider_subscription_id: key,
      product_id: e.product_id ?? null,
      started_at: change.started_at ?? (e.purchased_at_ms ? new Date(e.purchased_at_ms).toISOString() : null),
      refunded_at: change.refunded_at ?? null,
    },
    { onConflict: "source,provider_subscription_id" },
  );
  if (error) throw new Error(`could not save subscription: ${error.message}`);
}
