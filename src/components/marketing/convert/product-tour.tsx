"use client";

import { useState } from "react";

export type TourStop = { id: string; label: string; title: string; body: string; status: string };

/**
 * The real app, one area at a time: tabs on every screen size, the screenshot cross-fades between areas.
 * Screenshots are the live demo with its sample person, Alex. No autoplay; the visitor chooses.
 */
export function ProductTour({ stops }: { stops: TourStop[] }) {
  const [active, setActive] = useState(0);
  const s = stops[active];
  return (
    <div className="lp-tour">
      <div className="lp-tabs" role="tablist" aria-label="Areas of the app">
        {stops.map((t, i) => (
          <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={i === active} aria-controls="lp-tour-panel" className="lp-tab" onClick={() => setActive(i)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="lp-tour-grid" id="lp-tour-panel" role="tabpanel" aria-labelledby={`tab-${s.id}`}>
        <div className="lp-step" key={s.id}>
          <h3>{s.title}</h3>
          <p>{s.body}</p>
          <p className="lp-status">{s.status}</p>
        </div>
        <figure className="lp-tour-frame">
          <div className="lp-tour-stack">
            {stops.map((t, i) => (
              <picture key={t.id} className={i === active ? "is-active" : ""}>
                <source media="(max-width: 1020px)" srcSet={`/landing/app/${t.id}-phone.webp`} width={600} height={1218} />
                <img
                  src={`/landing/app/${t.id}-desktop.webp`}
                  width={1600}
                  height={953}
                  alt={i === active ? `${t.label} in the Arovenna app, with sample data` : ""}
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
