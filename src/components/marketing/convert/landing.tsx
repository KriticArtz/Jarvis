import Link from "next/link";
import { LogoMark, Wordmark } from "@/components/logo";
import { BeginButton } from "./begin-button";
import { EarlyAccessButton } from "./early-access-button";
import { LandingMotion } from "./motion";
import { ProductTour, type TourStop } from "./product-tour";
import { Pricing } from "./pricing";
import "./landing.css";

/**
 * The public landing page, built to convert: what it is and who it's for in the first screen, the real app early,
 * one primary action (Get early access, the real waitlist form) and one secondary (the no-sign-up demo). People who
 * want to start today can still begin the guest climb from a quiet text link.
 * Motion is purposeful and optional (motion.tsx): a short hero entrance, reveal-once sections, a slow mountain
 * parallax, a sticky product tour and one animated progress ring. Everything reads without JavaScript.
 * Everything stated here is true of the live product today; anything not ready says "coming".
 */

const PROBLEMS = [
  { title: "Goals in five places", body: "Notes, a fitness app, a budget sheet, your head." },
  { title: "Routines that fade", body: "Great first week. Then life gets busy." },
  { title: "One area slips", body: "Work wins. Health and money wait." },
  { title: "Knowing isn't doing", body: "You know what to change. Starting is the hard part." },
];

const STEPS = [
  { n: "1", title: "Say what you want", body: "One goal, about a minute." },
  { n: "2", title: "Get a plan that fits", body: "Milestones around your real week." },
  { n: "3", title: "Take today's step", body: "Finish it and you move up your mountain." },
];

const TOUR: TourStop[] = [
  {
    id: "home",
    label: "Home",
    title: "One goal, one mountain, one next step",
    body: "Your goal is the mountain, milestones are camps, and every task moves you up.",
    status: "Live",
  },
  {
    id: "advisor",
    label: "AI advisor",
    title: "An advisor that knows your week",
    body: "It answers from your goals and your week, not generic tips.",
    status: "Live. A real answer from the demo.",
  },
  {
    id: "health",
    label: "Health",
    title: "Sleep, steps and energy shape the plan",
    body: "A short night means a lighter plan, not a guilt trip.",
    status: "Logging is live. Phone sync is coming.",
  },
  {
    id: "finances",
    label: "Finances",
    title: "Money goals next to everything else",
    body: "Budgets and savings goals, planned alongside everything else.",
    status: "Sample data. Bank linking is coming.",
  },
  {
    id: "progress",
    label: "Progress",
    title: "See that you're actually moving",
    body: "Follow-through, streaks and milestones across your whole life.",
    status: "Live",
  },
  {
    id: "review",
    label: "Weekly review",
    title: "Check-ins and a weekly review",
    body: "A weekly look at what you really did, then a better next week.",
    status: "Live. Push, email and text check-ins are coming.",
  },
];

const OUTCOMES = [
  { title: "Clarity", body: "You know the one thing that matters today." },
  { title: "Consistency", body: "Small steps, most days. You can see the climb." },
  { title: "Control", body: "One plan holds work, health and money." },
];

const FAQ = [
  {
    q: "What is Arovenna?",
    a: "An AI planner for your whole life. It turns your goals into a plan around your real week, with one next step each day.",
  },
  {
    q: "Who is it for?",
    a: "Busy people with real goals who keep starting over on them.",
  },
  {
    q: "What do I get with early access?",
    a: "You hear first when Arovenna launches, including the phone apps. Just your email, no payment.",
  },
  {
    q: "Can I use it now?",
    a: "Yes. The web app is open and free. Begin your ascent, no account needed until you save.",
  },
  {
    q: "Is my data private?",
    a: "We don't sell it or use it to train AI models, and you can delete it any time.",
  },
  {
    q: "Does it connect to my calendar?",
    a: "Yes, if you choose. Connect Google Calendar and Arovenna reads your events so your plan fits around them. It only adds or moves an event after you OK it. Apple Calendar will connect through the iPhone app. Disconnect any time and the copies we keep are deleted. Details in our Privacy Policy.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes, in your phone's browser today. iPhone and Android apps are on the way.",
  },
  {
    q: "Is it medical or financial advice?",
    a: "No. It helps you plan and follow through, and doesn't replace a professional.",
  },
];

function Brand() {
  return (
    <Link href="/" className="lp-brand" aria-label="Arovenna home">
      <LogoMark className="lp-mark" />
      <Wordmark className="lp-word" />
    </Link>
  );
}

export function ConvertLanding() {
  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <Brand />
          <nav className="lp-links" aria-label="Main">
            <a href="#how" className="lp-hide-m">How it works</a>
            <a href="#product" className="lp-hide-m">The app</a>
            <a href="#faq" className="lp-hide-m">FAQ</a>
            <Link href="/login">Sign in</Link>
            <EarlyAccessButton source="nav" size="sm" />
          </nav>
        </div>
      </header>

      <main>
        {/* 1 HERO: what it is, who it's for, why it matters, what to do next */}
        <section className="lp-hero" aria-labelledby="hero-h">
          <div className="lp-hero-bg" aria-hidden>
            <div className="lp-hero-art" />
            <div className="lp-hero-glow" />
          </div>
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="lp-brandline lp-e1">
                Your Life. <em>In Alignment.</em>
              </p>
              <h1 id="hero-h" className="lp-e2">
                Take control of the life <em>you&rsquo;re building.</em>
              </h1>
              <p className="lp-lede lp-e3">
                The AI planner for busy people with big goals. One plan for your health, money, work and life, with a clear next step each day.
              </p>
              <div className="lp-ctas lp-e4">
                <EarlyAccessButton source="hero" />
                <Link href="/demo" className="lp-btn lp-btn-line">
                  Explore the demo
                </Link>
              </div>
              <div className="lp-reassure lp-e4">
                Early access is free, just your email. Want to start today? <BeginButton variant="link" />
              </div>
            </div>
            <figure className="lp-hero-shot lp-e5">
              <div className="lp-toast" aria-hidden>
                <span className="lp-toast-check">&#10003;</span>
                <span>
                  <b>Workout done</b>
                  <small>You moved up toward the summit</small>
                </span>
              </div>
              <picture>
                <source media="(max-width: 760px)" srcSet="/landing/app/home-phone.webp" width={600} height={1218} />
                <img src="/landing/app/home-desktop.webp" width={1600} height={953} alt="Arovenna Home: a goal shown as a mountain with milestones, and the advisor's next step" fetchPriority="high" />
              </picture>
              <figcaption>The real app &middot; sample data</figcaption>
            </figure>
          </div>
        </section>

        {/* 2 PROBLEM */}
        <section className="lp-sec" aria-labelledby="problem-h">
          <div className="lp-wrap lp-rv">
            <h2 id="problem-h" className="lp-h2">
              Your goals are everywhere. <em>Your follow-through isn&rsquo;t.</em>
            </h2>
            <ul className="lp-grid4">
              {PROBLEMS.map((p) => (
                <li key={p.title} className="lp-card">
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 3 SOLUTION: how the pieces come together */}
        <section className="lp-sec lp-sec-tint" id="how" aria-labelledby="how-h">
          <div className="lp-wrap lp-rv">
            <h2 id="how-h" className="lp-h2">
              One place for all of it. <em>One next step.</em>
            </h2>
                        <div className="lp-flow" aria-label="How Arovenna brings it together">
              <ul className="lp-areas">
                <li>Life</li>
                <li>Health</li>
                <li>Finances</li>
                <li>Progress</li>
              </ul>
              <span className="lp-flow-arrow" aria-hidden />
              <div className="lp-flow-advisor">
                <span className="lp-flow-k">Your advisor</span>
                <span>Looks at all four together</span>
              </div>
              <span className="lp-flow-arrow" aria-hidden />
              <div className="lp-flow-next">
                <span className="lp-flow-k">Example &middot; up next at 6:00 PM</span>
                <b>Workout, upper body</b>
                <span>It moves &ldquo;Exercise&rdquo; forward.</span>
              </div>
              <div className="lp-ring" aria-label="Example goal: emergency fund, 52% of the way to the summit">
                <svg viewBox="0 0 120 120" aria-hidden>
                  <circle cx="60" cy="60" r="52" className="lp-ring-t" />
                  <circle cx="60" cy="60" r="52" className="lp-ring-v" style={{ ["--p" as string]: 52 }} />
                </svg>
                <span className="lp-ring-n">
                  <b className="lp-count" data-to="52">52</b>%
                </span>
                <span className="lp-ring-l">Emergency fund, to the summit</span>
              </div>
            </div>
            <ol className="lp-steps">
              {STEPS.map((s) => (
                <li key={s.n}>
                  <span className="lp-num" aria-hidden>{s.n}</span>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </li>
              ))}
            </ol>
            <p className="lp-diff">
              To-do apps track tasks. Habit apps track streaks. <b>Arovenna connects the whole picture.</b>
            </p>
          </div>
        </section>

        {/* 4 PRODUCT: show, don't tell */}
        <section className="lp-sec" id="product" aria-labelledby="product-h">
          <div className="lp-wrap">
            <h2 id="product-h" className="lp-h2 lp-rv">
              See the app. <em>The real one.</em>
            </h2>
            <p className="lp-sub lp-rv">The live app with a sample person, Alex.</p>
            <ProductTour stops={TOUR} />
            <div className="lp-demo-cta">
              <div>
                <b>Try it yourself.</b>
                <span>No sign-up.</span>
              </div>
              <Link href="/demo" className="lp-btn lp-btn-dark">
                Explore the demo
              </Link>
            </div>
          </div>
        </section>

        {/* 5 TRANSFORMATION */}
        <section className="lp-sec lp-sec-tint" aria-labelledby="outcome-h">
          <div className="lp-wrap lp-rv">
            <h2 id="outcome-h" className="lp-h2">
              Less figuring it out. <em>More getting it done.</em>
            </h2>
            <ul className="lp-grid3">
              {OUTCOMES.map((o) => (
                <li key={o.title} className="lp-outcome">
                  <h3>{o.title}</h3>
                  <p>{o.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 6 TRUST: privacy, honesty, pricing, questions */}
        <section className="lp-sec" id="trust" aria-labelledby="trust-h">
          <div className="lp-wrap lp-rv">
            <h2 id="trust-h" className="lp-h2">
              Built to be trusted <em>with your life.</em>
            </h2>
            <ul className="lp-grid3 lp-trust">
              <li className="lp-card">
                <h3>Your data stays yours</h3>
                <p>Never sold, never used to train AI. Delete it any time.</p>
                <Link href="/privacy">Privacy Policy</Link>
              </li>
              <li className="lp-card">
                <h3>You stay in charge</h3>
                <p>Nothing on your calendar changes without your OK.</p>
              </li>
              <li className="lp-card">
                <h3>No made-up reviews</h3>
                <p>We&rsquo;re new. Try the demo and judge for yourself.</p>
                <Link href="/demo">Explore the demo</Link>
              </li>
            </ul>

            <Pricing />

            <div className="lp-faq" id="faq">
              <h3 className="lp-faq-h">Questions</h3>
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}

            </div>
          </div>
        </section>

        {/* 7 FINAL CTA */}
        <section className="lp-final lp-rv" aria-labelledby="final-h">
          <div className="lp-final-art" aria-hidden>
            <div className="lp-final-night" />
            <div className="lp-final-dawn" />
          </div>
          <div className="lp-wrap lp-final-in">
            <h2 id="final-h">
              Your next chapter <em>starts with a decision.</em>
            </h2>
            <p>Join early access. Be first in line at launch.</p>
            <div className="lp-ctas lp-ctas-c">
              <EarlyAccessButton source="summit" />
              <Link href="/demo" className="lp-btn lp-btn-line">
                Explore the demo
              </Link>
            </div>
            <div className="lp-final-start">
              Ready now? <BeginButton variant="link" />
            </div>
            <p className="lp-tag">Your Life. In Alignment.</p>
          </div>
        </section>
      </main>

      <LandingMotion />
      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-in">
          <span className="lp-foot-brand">
            <LogoMark className="lp-mark-sm" /> &copy; 2026 Arovenna
          </span>
          <nav aria-label="Footer" className="lp-foot-links">
            <Link href="/demo">Demo</Link>
            <Link href="/early-access">Early access</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/signup">Create account</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/subscriptions">Subscription &amp; Refunds</Link>
            <Link href="/cookies">Cookie Policy</Link>
            <Link href="/accessibility">Accessibility</Link>
            <Link href="/privacy-requests">Data Deletion &amp; Privacy Requests</Link>
          </nav>
        </div>
        <p className="lp-wrap lp-credit">Mountain artwork rendered from Mapzen / AWS Terrain Tiles (SRTM, NASA; EU-DEM, Copernicus).</p>
      </footer>
    </div>
  );
}
