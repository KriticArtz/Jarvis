import { NextResponse, type NextRequest } from "next/server";
import { clientIp, registerSignup, verifyTurnstile } from "@/lib/waitlist/server";
import { EARLY_ACCESS_ERRORS, HONEYPOT_FIELD, earlyAccessSchema } from "@/lib/waitlist/shared";

const MAX_BODY_BYTES = 8_192;

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

/** True when the request comes from a page on this site (blocks cross-site form posts). */
function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Early-access (waitlist) registration. Public: no account needed.
 * Duplicates get the same response as new signups, so the form can't be used
 * to find out whether an email is on the list.
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return error(EARLY_ACCESS_ERRORS.verification, 403);

  const raw = await request.text().catch(() => "");
  if (raw.length > MAX_BODY_BYTES) return error(EARLY_ACCESS_ERRORS.verification, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return error(EARLY_ACCESS_ERRORS.verification, 400);
  }

  const parsed = earlyAccessSchema.safeParse(body);
  if (!parsed.success) return error(parsed.error.issues[0].message, 400);

  // Honeypot filled in: a bot. Answer as if it worked and store nothing.
  if (parsed.data[HONEYPOT_FIELD]) return NextResponse.json({ ok: true });

  const ip = clientIp(request.headers);
  const expectedHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!(await verifyTurnstile({ token: parsed.data.turnstileToken, ip, expectedHost }))) {
    return error(EARLY_ACCESS_ERRORS.verification, 400);
  }

  const result = await registerSignup(parsed.data, ip);
  if (result === "rate_limited") return error(EARLY_ACCESS_ERRORS.rateLimited, 429);
  if (result === "unavailable") return error(EARLY_ACCESS_ERRORS.unavailable, 503);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
