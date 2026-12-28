import type { Metadata } from "next";
import { EarlyAccessForm } from "@/components/early-access/early-access-form";
import { SiteShell } from "@/components/site/site-shell";
import { EARLY_ACCESS_COPY } from "@/lib/waitlist/shared";

export const metadata: Metadata = {
  title: EARLY_ACCESS_COPY.title,
  description: EARLY_ACCESS_COPY.body,
  alternates: { canonical: "/early-access" },
};

/** Standalone early-access page; the landing page opens the same form in a dialog. */
export default function EarlyAccessPage() {
  return (
    <SiteShell>
      <section className="site-panel site-card wide">
        <EarlyAccessForm source="page" headingLevel={1} tone="light" />
      </section>
      <p className="site-tagline">
        Your Life. <em>In Alignment.</em>
      </p>
    </SiteShell>
  );
}
