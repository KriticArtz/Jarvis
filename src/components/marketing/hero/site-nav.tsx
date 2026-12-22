import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { brand } from "@/config/brand";
import { Wordmark } from "@/components/logo";
import { cn } from "@/lib/cn";
import { NavShell } from "./nav-shell";
import { BEGIN_HREF, NAV_LINKS, SIGN_IN_HREF } from "./nav-links";
import styles from "./hero.module.css";


/**
 * The landing page's navigation: the Arovenna emblem and wordmark on the
 * left; two section links, Sign In and one primary action on the right.
 * Clear over the hero, solid once the page scrolls; a menu on small screens.
 */
export function SiteNav() {
  return (
    <NavShell
      brand={
        <Link href="/" className={cn(styles.brand, styles.focusable)} aria-label={`${brand.name} home`}>
          <Image src="/brand/arovenna-emblem.png" alt="" width={671} height={634} sizes="40px" className={styles.brandMark} preload />
          <Wordmark className={styles.brandWord} />
        </Link>
      }
      links={
        <ul className={styles.links}>
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className={cn(styles.link, styles.focusable)}>
                {l.label}
              </a>
            </li>
          ))}
          <li>
            <Link href={SIGN_IN_HREF} className={cn(styles.link, styles.focusable)}>
              Sign In
            </Link>
          </li>
          <li>
            <Link href={BEGIN_HREF} className={cn(styles.cta, styles.navCta)}>
              Begin Your Ascent
              <ArrowRight className={cn("size-4", styles.ctaArrow)} aria-hidden />
            </Link>
          </li>
        </ul>
      }
    />
  );
}
