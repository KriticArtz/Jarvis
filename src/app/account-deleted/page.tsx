import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { ButtonLink } from "@/components/ui/button";
import { SiteShell } from "@/components/site/site-shell";

export const metadata: Metadata = { title: "Account deleted" };

export default function AccountDeletedPage() {
  return (
    <SiteShell>
      <div className="site-panel site-card text-center">
        <h1>Your account has been deleted</h1>
        <p className="mt-4 leading-relaxed text-muted">
          Your {brand.name} account and all of its data have been permanently removed. Thanks for giving it a try.
        </p>
        <ButtonLink href="/" size="lg" className="mt-7 w-full">
          Back to home
        </ButtonLink>
      </div>
    </SiteShell>
  );
}
