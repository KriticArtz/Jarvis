import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { AscentLanding } from "@/components/marketing/ascent/ascent-landing";

export const metadata: Metadata = { title: { absolute: `${brand.name} — ${brand.tagline}` }, alternates: { canonical: "/" } };

/**
 * Public landing page: one continuous climb through a real alpine range, with the product demos along the way
 * (src/components/marketing/ascent). Get Early Access, in the bar, the hero and the summit, opens the real
 * early-access form.
 */
export default function LandingPage() {
  return <AscentLanding />;
}
