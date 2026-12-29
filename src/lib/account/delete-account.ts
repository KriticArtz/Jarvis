import "server-only";
import type { DB } from "@/lib/data/db";
import { logError, logInfo } from "@/lib/observability/log";
import { disconnectGoogleCalendar } from "@/lib/integrations/calendar/sync";
import { plaidConfig } from "@/lib/env";
import { disconnectConnection } from "@/lib/money/sync";
import { cancelStripeForDeletion } from "@/lib/billing/stripe";

/**
 * Permanently delete a user. Deleting the auth user cascades to every
 * user-owned table (enforced by foreign keys with ON DELETE CASCADE and
 * verified by supabase/tests/rls_test.sql). `admin` must be the service-role
 * client — never exposed to the browser.
 */
export async function deleteUserAndData(admin: DB, userId: string): Promise<{ ok: boolean }> {
  // Revoke third-party access first (best effort); the cascade removes the rest.
  try {
    await disconnectGoogleCalendar(admin, userId);
  } catch (err) {
    logError("account", "could not revoke Google Calendar access", { userId, message: (err as Error).message });
  }
  // Ask Plaid to remove every linked bank item, so its access ends with the account.
  try {
    const { data: banks } = await admin.from("financial_connections").select("id").eq("user_id", userId);
    const cfg = plaidConfig();
    for (const b of (banks ?? []) as { id: string }[]) await disconnectConnection(cfg, admin, userId, b.id);
  } catch (err) {
    logError("account", "could not remove bank connections", { userId, message: (err as Error).message });
  }
  // End a web Pro subscription so it never bills again. If Stripe can't be
  // reached, stop: deleting the account would leave a subscription nobody can cancel.
  try {
    await cancelStripeForDeletion(admin, userId);
  } catch (err) {
    logError("account", "could not cancel the Stripe subscription", { userId, message: (err as Error).message });
    return { ok: false };
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    logError("account", "deletion failed", { userId, status: error.status, code: error.code, message: error.message });
    return { ok: false };
  }
  logInfo("account", "deleted", { userId });
  return { ok: true };
}
