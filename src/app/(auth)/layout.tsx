import { SiteShell } from "@/components/site/site-shell";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <SiteShell>
      <div className="site-panel site-card">{children}</div>
      <p className="site-tagline">
        Your Life. <em>In Alignment.</em>
      </p>
    </SiteShell>
  );
}
