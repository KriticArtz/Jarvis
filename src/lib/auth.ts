import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/data/queries";
import type { Profile } from "@/lib/types/domain";
import { sessionKind } from "@/lib/session-kind";

/**
 * Verified current user (JWT validated via getClaims) plus a request-scoped
 * Supabase client. Redirects to /login when there is no session.
 * Cached per request so layouts and pages share it.
 */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) redirect("/login");
  return {
    supabase,
    userId,
    email: (data.claims.email as string | undefined) ?? null,
    // Demo sessions and guests are both Supabase anonymous users (see src/lib/session-kind.ts).
    isDemo: sessionKind(data.claims) === "demo",
    isGuest: sessionKind(data.claims) === "guest",
  };
});

/** Current user + profile. Redirects to onboarding if it isn't finished. */
export const requireOnboardedUser = cache(async () => {
  const { supabase, userId, email, isDemo, isGuest } = await requireUser();
  const profile = await getProfile(supabase, userId);
  if (!profile) redirect("/login");
  if (!profile.onboarding_completed_at) redirect(isDemo ? "/demo" : "/onboarding");
  return { supabase, userId, email, isDemo, isGuest, profile: profile as Profile };
});

/** For server actions / route handlers: returns null instead of redirecting. */
export async function getSessionUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;
  const kind = sessionKind(data.claims);
  // isAnonymous: demo or guest. Neither may reach outside services (texts, email, calendars, banks).
  return { supabase, userId, isDemo: kind === "demo", isGuest: kind === "guest", isAnonymous: kind !== "user" };
}
