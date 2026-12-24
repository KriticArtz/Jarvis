/* eslint-disable @next/next/no-img-element -- the emblem is a small static PNG shared with the landing page's nav */
import Link from "next/link";
import type { ReactNode } from "react";
import { Cormorant_Garamond } from "next/font/google";
import { brand } from "@/config/brand";
import { LegalLinks } from "@/components/legal/legal-links";
import { SITE_APPEARANCE_KEY } from "./appearance-key";
import { SiteAppearanceToggle } from "./site-appearance-toggle";
import "./site.css";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", weight: ["500", "600"], style: ["normal", "italic"], subsets: ["latin"] });

/**
 * Applies the visitor's saved appearance before first paint. Same key and same default (dark) as the
 * landing page, so a choice made on the homepage carries over to every public page and back.
 */
const APPEARANCE_BOOT = `try{if(localStorage.getItem(${JSON.stringify(SITE_APPEARANCE_KEY)})==="light")document.currentScript.parentElement.dataset.mode="light"}catch(e){}`;

/** AROVENNA wordmark, the same drawing the landing page's nav uses. */
const WORDMARK =
  "M241,856 L248,856 L209,930 L203,930 Z M241,856 L248,856 L286,930 L274,930 Z M335,856 L346,856 L346,930 L335,930 Z M346,856 L362,856 C380,856 386,866 386,876 C386,887 379,896 362,896 L346,896 L346,891 L360,891 C371,891 375,884 375,876 C375,867 370,861 360,861 L346,861 Z M357,896 L368,896 L389,930 L377,930 Z M473,855.5 A40,37.5 0 1 0 473.01,855.5 Z M473,860.5 A29,32.5 0 1 1 472.99,860.5 Z M550,856 L562,856 L590,930 L582,930 Z M614,856 L620,856 L590,930 L583,930 Z M666,856 L677,856 L677,930 L666,930 Z M677,856 L713,856 L713,861 L677,861 Z M677,889 L703,889 L703,894 L677,894 Z M677,925 L714,925 L714,930 L677,930 Z M764,856 L770,856 L770,930 L764,930 Z M818,856 L824,856 L824,930 L818,930 Z M764,856 L776,856 L824,930 L812,930 Z M878,856 L884,856 L884,930 L878,930 Z M932,856 L938,856 L938,930 L932,930 Z M878,856 L890,856 L938,930 L926,930 Z M1010,856 L1017,856 L983,930 L977,930 Z M1010,856 L1017,856 L1051,930 L1038,930 Z";

function Brand({ small }: { small?: boolean }) {
  return (
    <Link className={small ? "site-brand sm" : "site-brand"} href="/" aria-label={`${brand.name} home`}>
      <img src="/brand/arovenna-emblem.png" alt="" />
      <svg viewBox="196 850 862 86" aria-hidden="true">
        <path d={WORDMARK} />
      </svg>
    </Link>
  );
}

function SiteNav() {
  return (
    <header className="site-nav">
      <Brand />
      <nav className="site-links" aria-label="Main">
        <Link href="/#s2" className="hide-m">
          How it works
        </Link>
        <Link href="/login" className="hide-m">
          Sign In
        </Link>
        <SiteAppearanceToggle />
        <Link href="/signup" className="site-btn-o hide-m">
          Create Account
        </Link>
        <Link href="/early-access" className="site-btn-o hide-m">
          Get Early Access
        </Link>
        <Link href="/demo" className="site-btn-g">
          Try the Demo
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
 * The frame every public page outside the app shares with the landing page: the same navigation, the
 * same mountain under the moon (dark) or the sun (light) as a still backdrop, the same type and palette,
 * and the same footer. `variant="focus"` centres one card (sign-in, early access); `"document"` gives a
 * long reading column (policies).
 */
export function SiteShell({ children, variant = "focus" }: { children: ReactNode; variant?: "focus" | "document" }) {
  return (
    <div className={`site site-${variant} ${cormorant.variable}`} data-mode="dark" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT }} />
      <div className="site-backdrop" aria-hidden="true">
        <div className="site-art site-art-dark" />
        <div className="site-art site-art-light" />
        <div className="site-fade" />
      </div>
      <SiteNav />
      <div className="site-body">{children}</div>
      <SiteFooter />
    </div>
  );
}
