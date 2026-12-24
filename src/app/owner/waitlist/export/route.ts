import { NextResponse } from "next/server";
import { getAllSignups, getWaitlistOwner } from "@/lib/waitlist/server";
import { toCsv } from "@/lib/waitlist/csv";
import { logInfo } from "@/lib/observability/log";

export const dynamic = "force-dynamic";

/** CSV of every early-access signup. Owners only; anyone else gets a 404. */
export async function GET() {
  const owner = await getWaitlistOwner();
  if (!owner) return new NextResponse("Not found", { status: 404 });

  const rows = await getAllSignups();
  logInfo("waitlist", "owner exported the waitlist", { rows: rows.length });
  const csv = toCsv(
    ["email", "first_name", "registered_at_utc", "consent_at_utc", "source"],
    rows.map((r) => [r.email, r.first_name, r.created_at, r.consent_at, r.source]),
  );
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="arovenna-early-access-${date}.csv"`,
      "Cache-Control": "no-store, private",
      "X-Robots-Tag": "noindex",
    },
  });
}
