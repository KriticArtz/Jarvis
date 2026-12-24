"use client";

import { useEffect, useRef } from "react";
import { SITE_APPEARANCE_KEY } from "./appearance-key";

/**
 * The moon / sun switch from the landing page's nav, for the other public pages. It flips data-mode on
 * the page frame (.site), which switches the app's own light and dark tokens, and remembers the choice
 * under the landing page's key so the homepage opens in the same appearance.
 */
const label = (light: boolean) => (light ? "Switch to dark appearance" : "Switch to light appearance");

export function SiteAppearanceToggle() {
  const button = useRef<HTMLButtonElement>(null);

  // The icons follow data-mode in CSS; only the label needs the saved appearance after the first paint.
  useEffect(() => {
    button.current?.setAttribute("aria-label", label(document.querySelector<HTMLElement>(".site")?.dataset.mode === "light"));
  }, []);

  function toggle() {
    const el = document.querySelector<HTMLElement>(".site");
    if (!el) return;
    const light = el.dataset.mode !== "light";
    el.dataset.mode = light ? "light" : "dark";
    button.current?.setAttribute("aria-label", label(light));
    try {
      localStorage.setItem(SITE_APPEARANCE_KEY, light ? "light" : "dark");
    } catch {}
  }

  return (
    <button type="button" className="site-theme" ref={button} onClick={toggle} aria-label={label(false)}>
      <svg className="ic-moon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      </svg>
      <svg className="ic-sun" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
      </svg>
    </button>
  );
}
