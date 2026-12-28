import type { Metadata } from "next";
import { AscentLanding } from "@/components/marketing/ascent/ascent-landing";

export const metadata: Metadata = { title: "Previous landing page (V6)", robots: { index: false, follow: false } };

/** The previous cinematic landing page (V6), kept for comparison. Not linked from the site. */
export default function PreviousLandingPage() {
  return <AscentLanding />;
}
