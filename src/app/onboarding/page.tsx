import type { Metadata } from "next";
import { appInstallMetadata, appViewport } from "@/config/app-viewport";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGoals, getProfile } from "@/lib/data/queries";
import { resolvePersonalization } from "@/lib/personalization";
import { Ascent } from "./ascent";

export const viewport = appViewport;

export const metadata: Metadata = { ...appInstallMetadata, title: "The Ascent" };

/**
 * First run: The Ascent. Someone who already named themselves resumes at
 * "what do you want help with"; someone who already has a goal (e.g. from the
 * previous onboarding) only needs to step in.
 */
export default async function OnboardingPage() {
  const { supabase, userId, isGuest } = await requireUser();
  const profile = await getProfile(supabase, userId);
  if (!profile) redirect("/login");
  if (profile.onboarding_completed_at) redirect("/dashboard");
  const goals = await getGoals(supabase, userId, ["active", "paused"]);
  const { theme, appearance } = resolvePersonalization(profile);
  const initialStep = goals.length ? 6 : profile.display_name ? 2 : 0;

  return (
    <div data-theme={theme} data-mode={appearance} className="min-h-dvh bg-background text-foreground">
      <Ascent initialStep={initialStep} name={profile.display_name ?? ""} isGuest={isGuest} />
    </div>
  );
}
