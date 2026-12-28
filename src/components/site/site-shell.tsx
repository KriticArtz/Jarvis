import Link from "next/link";
import type { ReactNode } from "react";
import { Cormorant_Garamond } from "next/font/google";
import { brand } from "@/config/brand";
import { LegalLinks } from "@/components/legal/legal-links";
import { LogoMark, Wordmark } from "@/components/logo";
import "./site.css";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", weight: ["500", "600"], style: ["normal", "italic"], subsets: ["latin"] });

function Brand({ small }: { small?: boolean }) {
  return (
    <Link className={small ? "site-brand sm" : "site-brand"} href="/" aria-label={`${brand.name} home`}>
      <LogoMark className="site-mark" />
      <Wordmark className="site-word" />
    </Link>
  );
}

function SiteNav() {
  return (
    <header className="site-nav">
      <Brand />
      <nav className="site-links" aria-label="Main">
        <Link href="/#how" className="hide-m">
          How it works
        </Link>
        <Link href="/#product" className="hide-m">
          The app
        </Link>
        <Link href="/demo" className="hide-m">
          Demo
        </Link>
        <Link href="/login">Sign in</Link>
        <Link href="/early-access" className="site-btn-g">
          Get early access
        </Link>
      </nav>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="site-foot-top">
        <Brand small />
        <p className="site-brandline">
          Your Life. <em>In Alignment.</em>
        </p>
      </div>
      <nav className="site-foot-product" aria-label="Arovenna">
        <Link href="/demo">Demo</Link>
        <Link href="/early-access">Early access</Link>
        <Link href="/login">Sign in</Link>
        <Link href="/signup">Create account</Link>
      </nav>
      <LegalLinks className="site-foot-legal" />
      <p className="site-copy">
        © {new Date().getFullYear()} {brand.legal.entityName}
      </p>
    </footer>
  );
}

/**
 * The frame every public page outside the app shares with the landing page: the same ivory paper, forest
 * ink and champagne gold, the same navigation (Get early access as the one gold action), type and footer. `variant="focus"` centres one card (sign-in, early access); `"document"` gives a
 * long reading column (policies).
 */
export function SiteShell({ children, variant = "focus" }: { children: ReactNode; variant?: "focus" | "document" }) {
  return (
    <div className={`site site-${variant} ${cormorant.variable}`} data-mode="light">
      <SiteNav />
      <div className="site-body">{children}</div>
      <SiteFooter />
    </div>
  );
}
