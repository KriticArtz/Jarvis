"use client";

import { useEffect, useRef, useState } from "react";

export type TourStop = { id: string; label: string; title: string; body: string; status: string };

/**
 * The real app, one area at a time. Screenshots are the live demo with its sample person, Alex.
 * Desktop: the screenshot stays in place while the explanations scroll past, and it changes with them.
 * Phone and tablet: tabs. Normal scrolling either way; nothing is hijacked.
 */
export function ProductTour({ stops }: { stops: TourStop[] }) {
  const [active, setActive] = useState(0);
  const steps = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1021px)");
    let io: IntersectionObserver | null = null;
    const attach = () => {
      io?.disconnect();
      if (!wide.matches) return;
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
        },
        { rootMargin: "-45% 0px -45% 0px" },
      );
      steps.current.forEach((el) => el && io!.observe(el));
    };
    attach();
    wide.addEventListener("change", attach);
    return () => {
      io?.disconnect();
      wide.removeEventListener("change", attach);
    };
  }, []);

  return (
    <div className="lp-tour">
      <div className="lp-tabs" role="tablist" aria-label="Areas of the app">
        {stops.map((t, i) => (
          <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={i === active} aria-controls={`step-${t.id}`} className="lp-tab" onClick={() => setActive(i)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="lp-tour-grid">
        <div className="lp-tour-steps">
          {stops.map((s, i) => (
            <div
              key={s.id}
              id={`step-${s.id}`}
              ref={(el) => {
                steps.current[i] = el;
              }}
              data-i={i}
              className={`lp-step ${i === active ? "is-active" : ""}`}
              role="tabpanel"
              aria-labelledby={`tab-${s.id}`}
            >
              <span className="lp-step-k">{s.label}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
              <p className="lp-status">{s.status}</p>
            </div>
          ))}
        </div>
        <figure className="lp-tour-frame">
          <div className="lp-tour-stack">
            {stops.map((s, i) => (
              <picture key={s.id} className={i === active ? "is-active" : ""}>
                <source media="(max-width: 1020px)" srcSet={`/landing/app/${s.id}-phone.webp`} width={600} height={1218} />
                <img
                  src={`/landing/app/${s.id}-desktop.webp`}
                  width={1600}
                  height={953}
                  alt={i === active ? `${s.label} in the Arovenna app, with sample data` : ""}
                  loading={i === 0 ? "eager" : "lazy"}
                  decoding="async"
                />
              </picture>
            ))}
          </div>
          <figcaption>The real app &middot; sample data</figcaption>
        </figure>
      </div>
    </div>
  );
}
