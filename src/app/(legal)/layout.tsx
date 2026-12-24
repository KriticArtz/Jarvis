import { SiteShell } from "@/components/site/site-shell";
import { PolicyIndex } from "@/components/site/policy-index";

export default function LegalLayout({ children }: LayoutProps<"/">) {
  return (
    <SiteShell variant="document">
      <div className="site-doc">
        <PolicyIndex />
        <article className="site-panel site-article">
          <div className="site-eyebrow">Arovenna · Legal</div>
          {children}
        </article>
      </div>
    </SiteShell>
  );
}
