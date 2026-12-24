import { sessionKind } from "@/lib/session-kind";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarClock, HeartPulse, Landmark, ListChecks, MessageCircle, NotebookPen, Target, TrendingUp } from "lucide-react";
import { brand } from "@/config/brand";
import { createClient } from "@/lib/supabase/server";
import { appViewport } from "@/config/app-viewport";
import { Logo } from "@/components/logo";
import { ButtonLink } from "@/components/ui/button";
import { StartDemoForm } from "./start-demo-form";

export const viewport = appViewport;

export const metadata: Metadata = {
  title: "Interactive demo",
  description: `Explore the full ${brand.name} experience with a sample life: the advisor, planning, goals, health, finances, progress and check-ins.`,
};

const EXHAUSTED = "I'm exhausted lately, but I still want to get three workouts in this week. Help me figure out how.";

/** What the demo lets you try, where it lives, and whether it's live or simulated. */
const FEATURES = [
  {
    icon: MessageCircle,
    title: "Ask the advisor",
    body: `Try “${EXHAUSTED}” It answers from Alex's schedule, sleep, commitments and goals. Switch its style (Balanced, Structured or Challenging) in Settings.`,
    href: `/assistant?q=${encodeURIComponent(EXHAUSTED)}`,
    cta: "Ask it",
    mode: "Live AI, sample life",
  },
  { icon: ListChecks, title: "Plan the day", body: "A realistic plan around the calendar, tasks, energy, routines and deadlines. Accept it, change it, or move things.", href: "/plan/day", cta: "Plan Alex's day", mode: "Live" },
  { icon: Target, title: "Goals and milestones", body: "Weekly targets, consistency and milestones. Check off a task and watch the goal move.", href: "/goals", cta: "See goals", mode: "Live" },
  { icon: HeartPulse, title: "Health", body: "Sleep, activity and recovery over two weeks, and how short nights change what the advisor suggests.", href: "/health", cta: "See health", mode: "Sample entries, no device" },
  { icon: Landmark, title: "Finances", body: "Income, budgets and savings goals, with projections that say what they assume.", href: "/money", cta: "See finances", mode: "Sample plan, no bank connected" },
  { icon: TrendingUp, title: "Progress", body: "Goal completion, habit consistency, milestones and trends. Meaningful, not points.", href: "/progress", cta: "See progress", mode: "Live" },
  { icon: NotebookPen, title: "Check-ins and reviews", body: "Morning planning, evening reflection, the weekly review, and what happens after a missed workout.", href: "/review", cta: "Do a review", mode: "Live" },
  { icon: CalendarClock, title: "Calendar and schedule changes", body: "See how the week's commitments shape the plan. When the advisor suggests moving something, you confirm before anything changes.", href: "/calendar", cta: "Open the calendar", mode: "Simulated, no real calendar" },
];

export default async function DemoPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const inDemo = sessionKind(claims) === "demo";
  const signedInForReal = Boolean(claims?.sub) && claims?.is_anonymous !== true;

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-background text-foreground">
      <div aria-hidden className="bg-assistant pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-70 blur-3xl" />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
        <Logo />
        <ButtonLink href="/signup" variant="ghost" size="sm">
          Create account
        </ButtonLink>
      </header>

      <main className="relative mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <section className="grid items-center gap-10 pt-6 sm:pt-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16">
          <div>
            <p className="type-eyebrow text-gold-ink">Interactive demo · sample data</p>
            <h1 className="type-display mt-4 text-[44px] leading-[1.02] sm:text-[60px]">See what {brand.name} can become.</h1>
            <p className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-muted">
              Step into a week in the life of Alex: a full-time job, an online degree, a design studio on the side, and a goal to save. The advisor sees how it all fits together, and helps when it doesn&apos;t.
            </p>
            <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-muted">
              Everything is sample data. No real accounts, banks, devices or calendars are connected, and nothing you do leaves the demo.
            </p>
          </div>
          <div className="rounded-[28px] border border-line bg-surface p-6 shadow-card sm:p-8">
            {inDemo ? (
              <div className="flex flex-col gap-3">
                <p className="type-display text-[26px] leading-tight">Your demo is ready.</p>
                <ButtonLink href="/dashboard" size="lg" className="w-full">
                  Continue the demo
                </ButtonLink>
                <StartDemoForm label="Start over with a fresh demo" />
              </div>
            ) : (
              <>
                <p className="type-display text-[26px] leading-tight">Explore it yourself.</p>
                <p className="mb-5 mt-2 text-[14px] text-muted">No sign-up. The demo resets whenever you like.</p>
                <StartDemoForm />
              </>
            )}
            <p className="mt-3 text-[13px] text-muted">
              {signedInForReal ? "You're signed in to your own account. Starting the demo signs you out first; your account isn't affected." : "Sample data only. Nothing you do here touches anyone's real account."}
            </p>
          </div>
        </section>

        <section aria-labelledby="try-title" className="mt-16 sm:mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="try-title" className="type-display text-[32px] leading-tight sm:text-[40px]">
              What you can try
            </h2>
            <p className="max-w-[46ch] text-[14px] text-muted">Each card says what&apos;s live in the demo and what&apos;s simulated with sample data.</p>
          </div>
          <ul className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex flex-col rounded-panel bg-surface-raised p-5 shadow-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-gold-ink">
                    <f.icon className="size-5" strokeWidth={1.7} aria-hidden />
                  </span>
                  <span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-medium text-muted">{f.mode}</span>
                </div>
                <p className="mt-4 text-[16px] font-semibold">{f.title}</p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{f.body}</p>
                {inDemo ? (
                  <Link href={f.href} className="mt-auto inline-flex items-center gap-1 pt-4 text-[14px] font-semibold text-gold-ink hover:underline">
                    {f.cta} <ArrowUpRight className="size-4" aria-hidden />
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12 grid grid-cols-1 gap-4 rounded-panel border border-line p-6 sm:grid-cols-2 sm:p-8">
          <div>
            <h2 className="text-[15px] font-semibold">Live in the demo</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
              The advisor (real AI, with a message limit), planning, tasks, goals, check-ins and reviews. Changes you make are saved in your demo and show up everywhere at once.
            </p>
          </div>
          <div>
            <h2 className="text-[15px] font-semibold">Simulated with sample data</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
              Health (entries, not a device), finances (a plan, not a bank), and the calendar (commitments, not a real calendar). Nothing pretends to be connected, and no real event or transaction is ever changed.
            </p>
          </div>
        </section>

        <p className="mt-14 text-center text-[15px] text-muted">
          Ready for your own?{" "}
          <Link href="/signup" className="font-medium text-gold-ink hover:underline">
            Create your {brand.name}
          </Link>
        </p>
        <p className="mt-4 text-center text-[13px] text-muted">
          By starting the demo you agree to our{" "}
          <Link href="/terms" className="underline-offset-2 hover:underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline-offset-2 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
