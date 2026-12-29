import "server-only";
import type { DB } from "@/lib/data/db";

/**
 * Run a webhook handler at most once per event id. Returns "duplicate" when
 * it already ran; if the handler throws, the claim is released so the
 * provider's retry runs it again.
 */
export async function onceForEvent(admin: DB, provider: "stripe" | "revenuecat", eventId: string, eventType: string, run: () => Promise<void>): Promise<"done" | "duplicate"> {
  const { error } = await admin.from("billing_events").insert({ provider, event_id: eventId.slice(0, 200), event_type: eventType.slice(0, 100) });
  if (error) {
    if (error.code === "23505") return "duplicate";
    throw new Error(`could not record billing event: ${error.message}`);
  }
  try {
    await run();
    return "done";
  } catch (err) {
    await admin.from("billing_events").delete().eq("provider", provider).eq("event_id", eventId.slice(0, 200));
    throw err;
  }
}
