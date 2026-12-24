import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateNativeRequest, readJson } from "@/lib/integrations/native-auth";
import { safeNextPath } from "@/lib/routes";

/**
 * The phone app hands its signed-in user to the app it shows inside its web
 * view. Given the native session's bearer token, this returns a one-time,
 * short-lived sign-in link (Supabase magic-link token hash) on this site's own
 * /auth/callback, which creates a separate web session for the same user.
 * The native refresh token is never shared with the web view, and no email
 * is sent. Anonymous (demo) users are refused by authenticateNativeRequest.
 */
export async function POST(request: NextRequest) {
  const auth = await authenticateNativeRequest(request);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  const json = await readJson(request, 1024);
  const body = json.ok && json.body && typeof json.body === "object" ? (json.body as { next?: unknown }) : {};
  const next = safeNextPath(typeof body.next === "string" ? body.next : null, "/dashboard");

  const { data: user, error: userError } = await admin.auth.admin.getUserById(auth.userId);
  const email = user?.user?.email;
  if (userError || !email) return NextResponse.json({ error: "No email on this account" }, { status: 409 });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) return NextResponse.json({ error: "Could not start a web session" }, { status: 500 });

  const path = `/auth/callback?${new URLSearchParams({ token_hash: tokenHash, type: "magiclink", next }).toString()}`;
  return NextResponse.json({ path }, { headers: { "Cache-Control": "no-store" } });
}
