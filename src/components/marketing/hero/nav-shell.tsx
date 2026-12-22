"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { BEGIN_HREF, NAV_LINKS, SIGN_IN_HREF } from "./nav-links";
import styles from "./hero.module.css";


/**
 * The interactive parts of the bar: it turns solid once the page has
 * scrolled, and on small screens it opens a menu panel (Escape or a link
 * closes it, and focus returns to the button).
 */
export function NavShell({ brand, links }: { brand: ReactNode; links: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    // The panel is only for small screens; close it if the window widens.
    const mq = window.matchMedia("(min-width: 900px)");
    const onWide = () => mq.matches && setOpen(false);
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onWide);
    };
  }, [open]);

  return (
    <header className={styles.nav} data-scrolled={scrolled} data-open={open}>
      <nav aria-label="Main">
        <div className={styles.navInner}>
          {brand}
          {links}
          <button
            ref={button}
            type="button"
            className={cn(styles.menuButton, styles.focusable)}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
        <div id={panelId} className={styles.panel} hidden={!open}>
          <ul className={styles.panelList}>
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={cn(styles.panelLink, styles.focusable)} onClick={() => setOpen(false)}>
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <Link href={SIGN_IN_HREF} className={cn(styles.panelLink, styles.focusable)} onClick={() => setOpen(false)}>
                Sign In
              </Link>
            </li>
          </ul>
          <Link href={BEGIN_HREF} className={cn(styles.cta, styles.panelCta)} onClick={() => setOpen(false)}>
            Begin Your Ascent <ArrowRight className={cn("size-4", styles.ctaArrow)} aria-hidden />
          </Link>
        </div>
      </nav>
    </header>
  );
}
