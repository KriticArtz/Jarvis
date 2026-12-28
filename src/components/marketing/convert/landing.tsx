import Link from "next/link";
import { LogoMark, Wordmark } from "@/components/logo";
import { BeginButton } from "./begin-button";
import { ProductTour, type TourStop } from "./product-tour";
import "./landing.css";

/**
 * The public landing page, built to convert: what it is and who it's for in the first screen, the real app early,
 * one primary action (Begin your ascent, which starts the guest climb) and one secondary (the no-sign-up demo).
 * Everything stated here is true of the live product today; anything not ready says "coming".
 */

const PROBLEMS = [
  { title: "Goals in five places", body: "A notes app, a fitness app, a budget sheet, a calendar, and your head." },
  { title: "Routines that fade", body: "A great first week, then life gets busy and the plan quietly stops." },
  { title: "One area wins, another slips", body: "Work gets the attention, so health and money wait until later." },
  { title: "Knowing isn't doing", body: "You know what needs to change. Turning it into today's step is the hard part." },
];

const STEPS = [
  { n: "1", title: "Say what you want", body: "Pick a goal and tell it about your week. About a minute, no account needed." },
  { n: "2", title: "Get a plan that fits", body: "It breaks the goal into milestones and plans around your real time and energy." },
  { n: "3", title: "Take today's step", body: "One clear next step each day. Finish it and you move up your mountain." },
];

const TOUR: TourStop[] = [
  {
    id: "home",
    label: "Home",
    title: "One goal, one mountain, one next step",
    body: "Your main goal is the mountain and its milestones are camps. The advisor picks today's next step, and every task you finish moves you up.",
    status: "Live",
  },
  {
    id: "advisor",
    label: "AI advisor",
    title: "An advisor that knows your week",
    body: "Ask anything. It answers from your goals, plans and what you've logged, not from generic tips. Choose Balanced, Structured or Challenging.",
    status: "Live. The reply shown is a real answer from the demo.",
  },
  {
    id: "health",
    label: "Health",
    title: "Sleep, steps and energy shape the plan",
    body: "Log how you slept and moved in seconds. A short night means a lighter plan, not a guilt trip.",
    status: "Logging is live. Automatic sync from Apple Health and Health Connect is coming with the phone apps.",
  },
  {
    id: "finances",
    label: "Finances",
    title: "Money goals next to everything else",
    body: "Budgets, spending and savings goals in one view, so your advisor can plan with real numbers.",
    status: "Sample spending shown. Bank linking is coming soon.",
  },
  {
    id: "progress",
    label: "Progress",
    title: "See that you're actually moving",
    body: "Follow-through, active days, streaks and milestones across every area of your life. Meaningful, not points.",
    status: "Live",
  },
  {
    id: "review",
    label: "Weekly review",
    title: "Check-ins and a weekly review",
    body: "Morning planning, evening check-ins and a weekly review that looks at what you really did, then adjusts next week.",
    status: "Live in the app. Check-ins by text and email are coming soon.",
  },
];

const OUTCOMES = [
  { title: "Clarity", body: "You start each day knowing the one thing that matters, instead of rebuilding the plan in your head." },
  { title: "Consistency", body: "Small steps on most days add up. You can see the climb, so it's easier to keep going." },
  { title: "Control", body: "Work, health and money stop competing for attention, because one plan holds all of them." },
];

const FAQ = [
  {
    q: "What is Arovenna?",
    a: "An AI planner and accountability partner for your whole life. You set goals for things like health, money, work or study, and it turns them into a plan around your real week, with one clear next step each day.",
  },
  {
    q: "Who is it for?",
    a: "People with real goals and busy lives: a job, studies, a side project, a family. If you keep starting over on the same goals, it's built for you.",
  },
  {
    q: "What happens when I click Begin your ascent?",
    a: "You start right away, with no account. Pick a goal, answer a few quick questions, and get your first plan in about a minute. If you like it, save it with your email at the end.",
  },
  {
    q: "Is it free?",
    a: "Yes, right now it's free and needs no card. When paid plans arrive there will still be a free plan, and prices will be shown here before anything is ever charged.",
  },
  {
    q: "Is my data private?",
    a: "We don't sell your personal information and we don't use it to train AI models. You choose what to connect, and you can delete your account and data at any time.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes. It works in your phone's browser today, and you can add it to your home screen. iPhone and Android apps are on the way.",
  },
  {
    q: "Is it medical or financial advice?",
    a: "No. Arovenna helps you plan and follow through. It doesn't replace a doctor, a therapist or a financial adviser.",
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
            <BeginButton size="sm" />
          </nav>
        </div>
      </header>

      <main>
        {/* 1 HERO: what it is, who it's for, why it matters, what to do next */}
        <section className="lp-hero" aria-labelledby="hero-h">
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="lp-eyebrow">AI planner for busy people with big goals</p>
              <h1 id="hero-h">
                Take control of the life <em>you&rsquo;re building.</em>
              </h1>
              <p className="lp-lede">
                Arovenna turns your goals for health, money, work and life into one clear plan, and gives you the next step each day so you actually follow through.
              </p>
              <div className="lp-ctas">
                <BeginButton id="hero-begin" />
                <Link href="/demo" className="lp-btn lp-btn-line">
                  Explore the demo
                </Link>
              </div>
              <p className="lp-reassure">Free, no card. Your first plan in about a minute. The demo needs no sign-up.</p>
            </div>
            <figure className="lp-hero-shot">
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
          <div className="lp-wrap">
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
          <div className="lp-wrap">
            <h2 id="how-h" className="lp-h2">
              One place for all of it. <em>One next step.</em>
            </h2>
            <p className="lp-sub">Arovenna connects your goals, schedule, health and money, then tells you what to do next.</p>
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
              To-do apps track tasks. Habit apps track streaks. <b>Arovenna connects the whole picture</b> and plans the next step for you.
            </p>
          </div>
        </section>

        {/* 4 PRODUCT: show, don't tell */}
        <section className="lp-sec" id="product" aria-labelledby="product-h">
          <div className="lp-wrap">
            <h2 id="product-h" className="lp-h2">
              See the app. <em>The real one.</em>
            </h2>
            <p className="lp-sub">Every screen here is the live app with a sample person, Alex. Anything that isn&rsquo;t ready yet says so.</p>
            <ProductTour stops={TOUR} />
            <div className="lp-demo-cta">
              <div>
                <b>Try it with Alex&rsquo;s sample life.</b>
                <span>The full app, no sign-up, reset any time.</span>
              </div>
              <Link href="/demo" className="lp-btn lp-btn-dark">
                Explore the demo
              </Link>
            </div>
          </div>
        </section>

        {/* 5 TRANSFORMATION */}
        <section className="lp-sec lp-sec-tint" aria-labelledby="outcome-h">
          <div className="lp-wrap">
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
          <div className="lp-wrap">
            <h2 id="trust-h" className="lp-h2">
              Built to be trusted <em>with your life.</em>
            </h2>
            <ul className="lp-grid3 lp-trust">
              <li className="lp-card">
                <h3>Your data stays yours</h3>
                <p>We don&rsquo;t sell your personal information or use it to train AI models. Delete everything any time.</p>
                <Link href="/privacy">Privacy Policy</Link>
              </li>
              <li className="lp-card">
                <h3>You stay in charge</h3>
                <p>You choose what to connect. Nothing on your calendar changes until you confirm it.</p>
              </li>
              <li className="lp-card">
                <h3>No made-up reviews</h3>
                <p>Arovenna is new, so there are no testimonials here yet. Try the full demo and judge for yourself.</p>
                <Link href="/demo">Explore the demo</Link>
              </li>
            </ul>

            <div className="lp-price" id="pricing">
              <div>
                <p className="lp-eyebrow">Pricing</p>
                <h3>Free right now. No card.</h3>
                <p>
                  When paid plans arrive, there will still be a free plan, and prices will be posted here before anything is charged.
                </p>
              </div>
              <BeginButton />
            </div>

            <div className="lp-faq" id="faq">
              <h3 className="lp-faq-h">Questions</h3>
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
              <p className="lp-faq-more">
                Waiting for the phone apps? <Link href="/early-access">Get notified when they launch</Link>.
              </p>
            </div>
          </div>
        </section>

        {/* 7 FINAL CTA */}
        <section className="lp-final" aria-labelledby="final-h">
          <div className="lp-wrap lp-final-in">
            <h2 id="final-h">
              Your next chapter <em>starts with a decision.</em>
            </h2>
            <p>Make your first plan in about a minute. Free, no card.</p>
            <div className="lp-ctas lp-ctas-c">
              <BeginButton />
              <Link href="/demo" className="lp-btn lp-btn-line">
                Explore the demo
              </Link>
            </div>
            <p className="lp-tag">Your Life. In Alignment.</p>
          </div>
        </section>
      </main>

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
