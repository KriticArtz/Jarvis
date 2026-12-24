import { ButtonLink } from "@/components/ui/button";
import { SiteShell } from "@/components/site/site-shell";

export default function NotFound() {
  return (
    <SiteShell>
      <div className="site-panel site-card">
        <div className="site-eyebrow">404</div>
        <h1>Page not found</h1>
        <p className="mt-3 leading-relaxed text-muted">That page doesn&apos;t exist or you don&apos;t have access to it.</p>
        <ButtonLink href="/dashboard" size="lg" className="mt-7 w-full">
          Go to Today
        </ButtonLink>
      </div>
    </SiteShell>
  );
}
