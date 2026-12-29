/** Route groups shared by the proxy and layouts. */
export const PUBLIC_PATHS = ["/", "/login", "/signup", "/forgot-password", "/auth", "/demo", "/privacy", "/terms", "/subscriptions", "/cookies", "/accessibility", "/privacy-requests", "/account-deleted", "/design", "/early-access", "/push-sw.js"];
// Authenticated by Twilio/Resend/Stripe signature, RevenueCat header, CRON_SECRET / native-app bearer token / email token instead of a session cookie.
// (/api/push takes the phone app's bearer token or a browser session; the route checks either.)
export const API_PUBLIC_PATHS = ["/api/sms", "/api/cron", "/api/integrations/fitness", "/api/integrations/apple-calendar", "/api/email/inbound", "/api/email/unsubscribe", "/api/early-access", "/api/billing/stripe", "/api/billing/revenuecat", "/api/native", "/api/push"];

export function isPublicPath(pathname: string): boolean {
  if (API_PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true;
  return PUBLIC_PATHS.some((p) => (p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`)));
}

/** Only allow same-site relative redirects (prevents open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
