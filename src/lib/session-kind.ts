/*
 * Who a session belongs to. Both the demo and a guest are Supabase anonymous
 * users; they're told apart by the metadata set when the session starts:
 *   user   a real account (email confirmed or not)
 *   demo   the interactive demo: sample data, never a real account
 *   guest  someone trying The Ascent before creating an account; their own
 *          real data, kept once they save it with an email at the summit
 */
export type SessionKind = "user" | "demo" | "guest";

export function sessionKind(claims: { is_anonymous?: unknown; user_metadata?: unknown } | null | undefined): SessionKind {
  if (claims?.is_anonymous !== true) return "user";
  const meta = claims.user_metadata as { guest?: unknown } | undefined;
  return meta?.guest === true ? "guest" : "demo";
}
