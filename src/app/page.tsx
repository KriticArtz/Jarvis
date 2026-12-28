import type { Metadata } from "next";
import { ConvertLanding } from "@/components/marketing/convert/landing";

const TITLE = "Arovenna — Take control of the life you're building";
const DESCRIPTION =
  "Arovenna is an AI planner for busy people with big goals. It turns your goals for health, money, work and life into one plan, with a clear next step each day. Join early access or try the live demo, no sign-up.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: TITLE, description: DESCRIPTION },
  twitter: { title: TITLE, description: DESCRIPTION },
};

/**
 * Public landing page, built for conversion (src/components/marketing/convert): what it is in the first screen,
 * the real app early, one primary action (Begin your ascent = the guest climb) and the no-sign-up demo.
 * The previous cinematic page (V6) stays at /landing/v6 for comparison.
 */
export default function LandingPage() {
  return <ConvertLanding />;
}
