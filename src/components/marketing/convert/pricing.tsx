"use client";

import { useState } from "react";
import { BeginButton } from "./begin-button";
import { EarlyAccessButton } from "./early-access-button";

/**
 * Free (usable today) and Pro (coming at launch, can't be bought yet), with a monthly / annual switch.
 * Prices: $14.99 a month or $119.99 a year, set by Derick on 2026-12-28.
 */
export function Pricing() {
  const [annual, setAnnual] = useState(true);
  return (
    <div className="lp-pricing" id="pricing">
      <div className="lp-pricing-head">
        <h3>Pricing</h3>
        <div className="lp-switch" role="radiogroup" aria-label="Billing period">
          <button role="radio" aria-checked={!annual} className="lp-switch-o" onClick={() => setAnnual(false)}>
            Monthly
          </button>
          <button role="radio" aria-checked={annual} className="lp-switch-o" onClick={() => setAnnual(true)}>
            Yearly <span className="lp-save">Save 33%</span>
          </button>
          <span className="lp-switch-thumb" data-annual={annual} aria-hidden />
        </div>
      </div>
      <div className="lp-plans">
        <div className="lp-plan">
          <p className="lp-plan-name">Free</p>
          <p className="lp-plan-price">
            <b>$0</b>
          </p>
          <p className="lp-plan-note">Available today</p>
          <ul>
            <li>Goals, plans and your mountain</li>
            <li>A daily next step</li>
            <li>AI check-ins by push and email, twice a day</li>
            <li>Health and money tracking</li>
            <li>The AI advisor, a few messages a day</li>
          </ul>
          <BeginButton variant="link" />
        </div>
        <div className="lp-plan lp-plan-pro">
          <p className="lp-plan-name">
            Pro <span className="lp-soon">Coming at launch</span>
          </p>
          <p className="lp-plan-price" aria-live="polite">
            <b>{annual ? "$119.99" : "$14.99"}</b>
            <span>{annual ? "/ year" : "/ month"}</span>
          </p>
          <p className="lp-plan-note">{annual ? "That's $10 a month" : "Billed monthly"} &middot; 30-day money-back guarantee</p>
          <ul>
            <li>Everything in Free</li>
            <li>The AI advisor, up to 50 messages a day</li>
            <li>Up to 6 check-ins a day</li>
            <li>Text with your advisor, up to 600 texts a month</li>
            <li>Bank linking, when it arrives</li>
          </ul>
          <EarlyAccessButton source="page" label="Get early access" />
        </div>
      </div>
      <p className="lp-pricing-fine">Plans as they&rsquo;ll be at launch. Pro can&rsquo;t be bought yet, and nothing is ever charged without your OK. In the iPhone app, Apple handles refunds.</p>
    </div>
  );
}
