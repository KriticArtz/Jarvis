"use client";

import { useEffect } from "react";

/**
 * The page's motion, all of it optional: content is fully visible without JavaScript, and nothing runs
 * when the visitor prefers reduced motion.
 * - Sections marked .lp-rv fade up once when they enter the view, then stay put.
 * - The hero mountain drifts slower than the page (one transform, only while the hero is on screen).
 * - Elements marked .lp-count animate their number (and ring) to the real value once.
 */
export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".lp");
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.add("lp-still");
      return;
    }
    root.classList.add("lp-motion");

    const reveal = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("lp-in");
          reveal.unobserve(e.target);
          e.target.querySelectorAll<HTMLElement>(".lp-count").forEach(countUp);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );
    root.querySelectorAll(".lp-rv").forEach((el) => {
      // Anything already on screen at load is shown at once, so the first screen never waits.
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.9) {
        el.classList.add("lp-in", "lp-now");
        el.querySelectorAll<HTMLElement>(".lp-count").forEach(countUp);
      } else reveal.observe(el);
    });

    const hero = root.querySelector<HTMLElement>(".lp-hero");
    const art = root.querySelector<HTMLElement>(".lp-hero-art");
    let frame = 0;
    let visible = true;
    const vis = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (hero) vis.observe(hero);
    const onScroll = () => {
      if (!art || !visible || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        art.style.transform = `translate3d(0, ${Math.round(window.scrollY * 0.35)}px, 0)`;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      reveal.disconnect();
      vis.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}

/** Animate a number from 0 to its data-to value (and the ring around it) over about 0.9 s. */
function countUp(el: HTMLElement) {
  const to = Number(el.dataset.to ?? 0);
  const ring = el.closest(".lp-ring")?.querySelector<SVGCircleElement>("circle.lp-ring-v");
  const start = performance.now();
  const dur = 900;
  const step = (t: number) => {
    const k = Math.min(1, (t - start) / dur);
    const v = Math.round(to * (1 - Math.pow(1 - k, 3)));
    el.textContent = String(v);
    ring?.style.setProperty("--p", String(v));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
