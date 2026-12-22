"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ArrowLeft, ArrowRight, Briefcase, Check, Flame, HeartPulse, Landmark, Sprout, Users } from "lucide-react";
import type { ActionResult } from "@/lib/actions/result";
import { saveName, completeOnboarding } from "@/lib/actions/profile";
import { beginAscent } from "@/lib/actions/ascent";
import { setTaskStatus } from "@/lib/actions/tasks";
import { ArovennaSymbol, Wordmark } from "@/components/logo";
import { Mountain, MoonRing } from "@/components/brand/mountain";
import { FormMessage, Input } from "@/components/ui/field";
import { brand } from "@/config/brand";
import { cn } from "@/lib/cn";

/*
 * The Ascent: Arovenna's first minute. Welcome → the philosophy (and your
 * name) → what you want more of → your focus → a goal → a timeline → your
 * first move → your plan → your first win → into the app. Only two things
 * are saved along the way, and both are real: your name, then your goal and
 * first move (a priority task today, linked to the goal). The deeper setup
 * (routines, calendar, health, money, check-ins, appearance, the Advisor) is
 * optional and waits on Today.
 */

type AreaKey = "health" | "career" | "finances" | "discipline" | "relationships" | "growth";
interface GoalIdea {
  title: string;
  category: string;
  goal_type: "recurring" | "one_time";
  target_value: number | null;
  target_unit: string | null;
  period: "day" | "week" | "month" | null;
}

const AREAS: { key: AreaKey; label: string; icon: typeof HeartPulse; goals: GoalIdea[]; moves: string[] }[] = [
  {
    key: "health",
    label: "Health",
    icon: HeartPulse,
    goals: [
      { title: "Build a consistent fitness routine", category: "fitness", goal_type: "recurring", target_value: 3, target_unit: "times", period: "week" },
      { title: "Walk 30 minutes a day", category: "health", goal_type: "recurring", target_value: 30, target_unit: "minutes", period: "day" },
    ],
    moves: ["Go to the gym 3 times this week", "Take a 20 minute walk today", "Plan my meals for the week"],
  },
  {
    key: "career",
    label: "Career",
    icon: Briefcase,
    goals: [
      { title: "Advance my career", category: "career", goal_type: "recurring", target_value: 5, target_unit: "hours", period: "week" },
      { title: "Finish a portfolio project", category: "career", goal_type: "one_time", target_value: null, target_unit: null, period: null },
    ],
    moves: ["Block one hour for deep work", "Update my résumé", "Reach out to one mentor"],
  },
  {
    key: "finances",
    label: "Finances",
    icon: Landmark,
    goals: [
      { title: "Save $1,000", category: "money", goal_type: "one_time", target_value: 1000, target_unit: "dollars", period: null },
      { title: "Review my spending every week", category: "money", goal_type: "recurring", target_value: 1, target_unit: "times", period: "week" },
    ],
    moves: ["Review last month's spending", "Set up an automatic transfer to savings", "Cancel one subscription I don't use"],
  },
  {
    key: "discipline",
    label: "Discipline",
    icon: Flame,
    goals: [
      { title: "A daily focus block", category: "personal", goal_type: "recurring", target_value: 30, target_unit: "minutes", period: "day" },
      { title: "Wake up at the same time", category: "personal", goal_type: "recurring", target_value: 5, target_unit: "times", period: "week" },
    ],
    moves: ["Set tomorrow's alarm and lay out what I need", "Put my phone away for one focused hour", "Write tomorrow's three priorities tonight"],
  },
  {
    key: "relationships",
    label: "Relationships",
    icon: Users,
    goals: [{ title: "Quality time with people I care about", category: "relationships", goal_type: "recurring", target_value: 2, target_unit: "times", period: "week" }],
    moves: ["Call someone I've been meaning to", "Plan a dinner with a friend", "Send a thank-you message"],
  },
  {
    key: "growth",
    label: "Growth",
    icon: Sprout,
    goals: [
      { title: "Read every day", category: "reading", goal_type: "recurring", target_value: 20, target_unit: "minutes", period: "day" },
      { title: "Learn a new skill", category: "personal", goal_type: "recurring", target_value: 3, target_unit: "hours", period: "week" },
    ],
    moves: ["Read 10 pages tonight", "Pick a course and schedule the first lesson", "Journal for 5 minutes"],
  },
];

const TIMELINES = [
  { days: 30 as const, label: "30 days" },
  { days: 90 as const, label: "90 days" },
  { days: 365 as const, label: "1 year" },
];

const STEPS = 9;
const noopSubscribe = () => () => {};

export function Ascent({ initialStep, name }: { initialStep: number; name: string }) {
  const [step, setStep] = useState(initialStep);
  const [areas, setAreas] = useState<AreaKey[]>([]);
  const [focus, setFocus] = useState<AreaKey | null>(null);
  const [goal, setGoal] = useState<GoalIdea | null>(null);
  const [custom, setCustom] = useState("");
  const [customType, setCustomType] = useState<"recurring" | "one_time">("recurring");
  const [timeline, setTimeline] = useState<30 | 90 | 365>(90);
  const [move, setMove] = useState<string | null>(null);
  const [otherMove, setOtherMove] = useState("");
  const [saved, setSaved] = useState<{ goalId?: string; taskId?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const area = AREAS.find((a) => a.key === focus) ?? null;
  // Steps 3–7 build on earlier choices; if they're missing, show the step that asks for them.
  const shown = (step === 3 && !areas.length) || (step >= 4 && step <= 7 && !area) ? 2 : step;
  const go = (n: number) => {
    setError(null);
    setStep(n);
  };

  const chosenGoal: GoalIdea | null = custom.trim()
    ? {
        title: custom.trim(),
        category: area ? area.goals[0].category : "personal",
        goal_type: customType,
        target_value: customType === "recurring" ? 3 : null,
        target_unit: customType === "recurring" ? "times" : null,
        period: customType === "recurring" ? "week" : null,
      }
    : goal;
  const firstMove = (move === "__other" ? otherMove : move)?.trim() ?? "";

  const save = () =>
    start(async () => {
      if (!chosenGoal) return go(4);
      const res = await beginAscent({ goal: chosenGoal, timelineDays: timeline, firstStep: firstMove });
      if (!res.ok) return setError(res.error ?? "Something went wrong. Please try again.");
      setSaved({ goalId: res.goalId, taskId: res.taskId });
      if (res.error) setError(res.error);
      go(7);
    });

  const markDone = () =>
    start(async () => {
      if (!saved?.taskId) return;
      const res = await setTaskStatus(saved.taskId, "done");
      if (res.ok) setDone(true);
    });


  return (
    <div className="ascent relative flex min-h-dvh flex-col overflow-hidden">
      <Mountain className="pointer-events-none absolute inset-x-0 bottom-0 h-[46vh] w-full" altitude={null} trail={false} id="ascent" moon={shown === 0 || step === 3} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46vh] bg-gradient-to-b from-background via-transparent to-transparent" />

      <header className="relative z-10 flex h-16 items-center justify-between px-5 sm:px-8">
        {step > 0 && step < 7 ? (
          <button type="button" onClick={() => go(step === 4 && areas.length === 1 ? 2 : step - 1)} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[14px] text-muted hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden /> Back
          </button>
        ) : (
          <span />
        )}
        {step > 0 ? <Wordmark className="h-[10px] text-muted" /> : <span />}
        <span className="w-14" />
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-10">
        <div key={shown} className="ascent-step flex flex-1 flex-col">
          {shown === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <MoonRing className="size-44">
                <ArovennaSymbol className="size-24 text-gold" />
              </MoonRing>
              <h1 className="sr-only">{brand.name}</h1>
              <Wordmark className="mt-8 h-[18px] text-foreground" />
              <p className="type-display mt-4 text-[22px] italic text-gold-ink">{brand.appTagline}</p>
              <p className="mt-6 max-w-[30ch] text-[15px] text-muted">Your personal operating system for goals, habits, plans and progress.</p>
              <Primary onClick={() => go(1)} className="mt-10">
                Begin the ascent
              </Primary>
            </div>
          ) : null}

          {shown === 1 ? <NameStep name={name} onDone={() => go(2)} /> : null}

          {shown === 2 ? (
            <Step title="What do you want more of in your life?" subtitle="Choose any that matter right now.">
              <ul className="grid grid-cols-2 gap-3">
                {AREAS.map((a) => {
                  const on = areas.includes(a.key);
                  return (
                    <li key={a.key}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setAreas(on ? areas.filter((x) => x !== a.key) : [...areas, a.key])}
                        className={cn("ascent-choice flex h-24 w-full flex-col items-center justify-center gap-2 rounded-tile text-[14px] font-medium", on && "ascent-choice-on")}
                      >
                        <a.icon className="size-6" strokeWidth={1.6} aria-hidden />
                        {a.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Primary
                className="mt-auto"
                disabled={!areas.length}
                onClick={() => {
                  if (areas.length === 1) {
                    setFocus(areas[0]);
                    go(4);
                  } else go(3);
                }}
              >
                Continue
              </Primary>
            </Step>
          ) : null}

          {shown === 3 ? (
            <Step title="The Climb" subtitle="Growth isn't linear. It's a series of choices and consistent action toward something greater. Where will you start?">
              <ul className="flex flex-col gap-2.5">
                {AREAS.filter((a) => areas.includes(a.key)).map((a) => (
                  <li key={a.key}>
                    <button type="button" aria-pressed={focus === a.key} onClick={() => setFocus(a.key)} className={cn("ascent-choice flex min-h-14 w-full items-center gap-3 rounded-tile px-4 text-left text-[15px] font-medium", focus === a.key && "ascent-choice-on")}>
                      <a.icon className="size-5" strokeWidth={1.6} aria-hidden />
                      {a.label}
                    </button>
                  </li>
                ))}
              </ul>
              <Primary className="mt-auto" disabled={!focus} onClick={() => go(4)}>
                This is my focus
              </Primary>
            </Step>
          ) : null}

          {shown === 4 && area ? (
            <Step title="Let's set a goal." subtitle="Choose a goal that moves you forward, or write your own.">
              <ul className="flex flex-col gap-2.5">
                {area.goals.map((g) => (
                  <li key={g.title}>
                    <button
                      type="button"
                      aria-pressed={!custom.trim() && goal?.title === g.title}
                      onClick={() => {
                        setGoal(g);
                        setCustom("");
                      }}
                      className={cn("ascent-choice flex min-h-14 w-full items-center gap-3 rounded-tile px-4 text-left text-[15px] font-medium", !custom.trim() && goal?.title === g.title && "ascent-choice-on")}
                    >
                      <area.icon className="size-5 shrink-0" strokeWidth={1.6} aria-hidden />
                      <span className="flex-1">{g.title}</span>
                      {g.target_value ? (
                        <span className="text-[12px] text-muted">
                          {g.target_value} {g.target_unit}/{g.period}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-4">
                <label htmlFor="custom-goal" className="mb-1.5 block text-[13px] text-muted">
                  Or in your own words
                </label>
                <Input id="custom-goal" value={custom} maxLength={120} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. Run a half marathon" />
                {custom.trim() ? (
                  <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Kind of goal">
                    {(["recurring", "one_time"] as const).map((t) => (
                      <button key={t} type="button" role="radio" aria-checked={customType === t} onClick={() => setCustomType(t)} className={cn("ascent-choice h-10 flex-1 rounded-full text-[13px] font-medium", customType === t && "ascent-choice-on")}>
                        {t === "recurring" ? "A habit (3× a week)" : "Something to finish"}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <Primary className="mt-auto" disabled={!chosenGoal} onClick={() => go(5)}>
                Continue
              </Primary>
            </Step>
          ) : null}

          {shown === 5 && chosenGoal ? (
            <Step title="Set your timeline." subtitle={`How long are you giving “${chosenGoal.title}”?`}>
              <div className="flex gap-2" role="radiogroup" aria-label="Timeline">
                {TIMELINES.map((t) => (
                  <button key={t.days} type="button" role="radio" aria-checked={timeline === t.days} onClick={() => setTimeline(t.days)} className={cn("ascent-choice h-12 flex-1 rounded-full text-[14px] font-semibold", timeline === t.days && "ascent-choice-on")}>
                    {t.label}
                  </button>
                ))}
              </div>
              <p className="mt-4 text-[14px] text-muted">
                {timeline === 30 ? "A focused sprint: enough to prove it to yourself." : timeline === 90 ? "Ninety days is long enough for a habit to take root." : "A year to make it part of who you are."}
              </p>
              <Primary className="mt-auto" onClick={() => go(6)}>
                Continue
              </Primary>
            </Step>
          ) : null}

          {shown === 6 && area ? (
            <Step title="Your first move." subtitle="What's one action you can take this week? It goes on today's plan.">
              <ul className="flex flex-col gap-2.5">
                {[...area.moves, "__other"].map((m) => (
                  <li key={m}>
                    <button type="button" aria-pressed={move === m} onClick={() => setMove(m)} className={cn("ascent-choice flex min-h-14 w-full items-center gap-3 rounded-tile px-4 text-left text-[15px] font-medium", move === m && "ascent-choice-on")}>
                      <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-[6px] border", move === m ? "border-transparent bg-accent text-accent-foreground" : "border-line")}>
                        {move === m ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}
                      </span>
                      {m === "__other" ? "Something else…" : m}
                    </button>
                  </li>
                ))}
              </ul>
              {move === "__other" ? <Input className="mt-3" aria-label="Your first move" value={otherMove} maxLength={200} autoFocus onChange={(e) => setOtherMove(e.target.value)} placeholder="e.g. Sign up for a 5K" /> : null}
              <FormMessage>{error}</FormMessage>
              <Primary className="mt-auto" disabled={!firstMove || pending} onClick={save}>
                {pending ? "Saving your plan…" : "Make it my plan"}
              </Primary>
            </Step>
          ) : null}

          {shown === 7 && chosenGoal ? (
            <Step title="Your plan is ready.">
              <div className="mb-6 flex justify-center">
                <MoonRing className="size-36">
                  <ArovennaSymbol className="size-16 text-gold" />
                </MoonRing>
              </div>
              <ul className="flex flex-col gap-3 text-[15px]">
                <Summary label="Goal" value={chosenGoal.title} />
                <Summary label="Timeline" value={TIMELINES.find((t) => t.days === timeline)!.label} />
                <Summary label="First move" value={firstMove} note="On today's plan, marked as a priority" />
                <Summary label="Focus" value={area?.label ?? ""} />
              </ul>
              <FormMessage>{error}</FormMessage>
              <Primary className="mt-auto" onClick={() => go(8)}>
                Continue
              </Primary>
            </Step>
          ) : null}

          {shown === 8 ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <span className="celebrate-bloom flex size-28 items-center justify-center rounded-full shadow-[0_0_60px_-10px_var(--gold)] ring-1 ring-gold">
                <svg viewBox="0 0 24 24" className="celebrate-check size-12 text-gold" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
                </svg>
              </span>
              <h1 className="type-display mt-8 text-[44px] leading-none">First Win!</h1>
              <p className="mt-4 max-w-[30ch] text-[16px] text-muted">
                {done ? "You've already taken your first step. That's the climb begun." : "You chose your direction and committed to a first move. That's how every climb begins."}
              </p>
              {saved?.taskId && !done ? (
                <button type="button" onClick={markDone} disabled={pending} className="mt-5 text-[14px] font-medium text-gold-ink underline decoration-gold/50 underline-offset-4 hover:decoration-current">
                  {pending ? "Saving…" : "I've already done it"}
                </button>
              ) : null}
              <form action={completeOnboarding} className="mt-10 w-full">
                <Primary type="submit" className="w-full">
                  Enter {brand.name} <ArrowRight className="size-4" aria-hidden />
                </Primary>
              </form>
              <p className="mt-4 text-[13px] text-muted">Next: an optional 2–10 minute setup, whenever you like.</p>
            </div>
          ) : null}
        </div>

        {step > 0 && step < 8 ? (
          <ol className="mt-8 flex justify-center gap-1.5" aria-label={`Step ${step} of ${STEPS - 1}`}>
            {Array.from({ length: STEPS - 1 }, (_, i) => (
              <li key={i} className={cn("h-1.5 rounded-full transition-all duration-(--dur-3)", i + 1 === step ? "w-6 bg-gold" : i + 1 < step ? "w-1.5 bg-gold/60" : "w-1.5 bg-line")} />
            ))}
          </ol>
        ) : null}
      </main>
    </div>
  );
}

function Step({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-1 flex-col pt-6">
      <h1 className="type-display text-[36px] leading-[1.05]">{title}</h1>
      {subtitle ? <p className="mt-3 text-[15px] leading-relaxed text-muted">{subtitle}</p> : null}
      <div className="mt-7 flex flex-1 flex-col">{children}</div>
    </section>
  );
}

function Summary({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Check className="size-3" strokeWidth={3} aria-hidden />
      </span>
      <span>
        <span className="font-semibold">{label}:</span> {value}
        {note ? <span className="block text-[13px] text-muted">{note}</span> : null}
      </span>
    </li>
  );
}

function Primary({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "ascent-primary mt-8 inline-flex h-[54px] w-full items-center justify-center gap-2 rounded-full text-[16px] font-semibold transition-[transform,opacity] duration-(--dur-2) ease-soft active:scale-[0.97] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
        className,
      )}
    />
  );
}

function NameStep({ name, onDone }: { name: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(saveName, { ok: false });
  const tz = useSyncExternalStore(noopSubscribe, () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? "", () => "");
  const handled = useRef<ActionResult | null>(null);
  useEffect(() => {
    if (state.ok && handled.current !== state) {
      handled.current = state;
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-1 flex-col pt-6" noValidate>
      <h1 className="type-display text-[40px] leading-[1.04]">
        Your next chapter
        <br />
        starts here.
      </h1>
      <p className="mt-3 text-[15px] text-muted">First, what should we call you?</p>
      <input type="hidden" name="onboarding" value="1" />
      <input type="hidden" name="timezone" value={tz} />
      <Input className="mt-7 h-14 text-[17px]" name="display_name" aria-label="Your name" defaultValue={name} autoComplete="given-name" autoFocus maxLength={80} placeholder="First name or nickname" />
      <FormMessage>{state.ok ? null : (state.fieldErrors?.display_name ?? state.error)}</FormMessage>
      <div className="mt-auto flex justify-center">
        <button type="submit" disabled={pending} aria-label="Continue" className="ascent-orb mt-10 flex size-20 items-center justify-center rounded-full disabled:opacity-50">
          <ArrowRight className="size-6" aria-hidden />
        </button>
      </div>
    </form>
  );
}
