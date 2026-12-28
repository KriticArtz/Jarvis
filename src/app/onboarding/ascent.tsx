"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Flame,
  HeartPulse,
  Landmark,
  ListChecks,
  Pencil,
  RefreshCw,
  Sparkles,
  Sprout,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ActionResult } from "@/lib/actions/result";
import { saveName, completeOnboarding } from "@/lib/actions/profile";
import { anotherFirstAction, beginAscent, draftFirstPlan } from "@/lib/actions/ascent";
import { setTaskStatus } from "@/lib/actions/tasks";
import { FOCUS_OPTIONS, TIMELINE_OPTIONS, type FirstPlan, type FocusKey, type TimelineKey } from "@/lib/onboarding/first-plan";
import { formatTime12 } from "@/lib/time";
import { ArovennaSymbol, Wordmark } from "@/components/logo";
import { MoonRing } from "@/components/brand/mountain";
import { AscentMap, CAMPS } from "@/components/onboarding/ascent-map";
import { SaveClimb } from "@/components/onboarding/save-climb";
import { CalendarHold, HoldToCommit, InstallHint, PlanBuilding } from "@/components/onboarding/ascent-extras";
import { FormMessage, Input, Textarea } from "@/components/ui/field";
import { brand } from "@/config/brand";
import { cn } from "@/lib/cn";

/*
 * The Ascent: from intention to action, in about a minute.
 *   0 Welcome → 1 your name → 2 what you want help with → 3 what you want to
 *   accomplish (in your own words) and by when → 4 your first action (the
 *   advisor suggests; accept, change or ask for another) → 5 your starting
 *   plan, and why → 6 the First Win, where you can ask the advisor straight away.
 * Only the name and, at "Let's Begin", the plan you accepted are saved, as
 * real goals, a task, a reminder and advisor notes. Deeper personalization
 * waits in the app and is never required.
 */

const FOCUS_ICONS: Record<FocusKey, LucideIcon> = {
  growth: Sprout,
  fitness: HeartPulse,
  career: Briefcase,
  finances: Landmark,
  productivity: ListChecks,
  relationships: Users,
  habits: Flame,
  other: Sparkles,
};

const EXAMPLES: Record<FocusKey, string> = {
  growth: "I want to read more and keep learning",
  fitness: "I want to get back into shape",
  career: "I want to get promoted this year",
  finances: "I want to save $2,000 for an emergency fund",
  productivity: "I want to stop feeling behind every day",
  relationships: "I want more time with my family",
  habits: "I want to become more disciplined",
  other: "I want to finally start my side project",
};

const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function dayList(days: number[]): string {
  const s = [...new Set(days)].sort().join(",");
  if (s === "1,2,3,4,5,6,7") return "Every day";
  if (s === "1,2,3,4,5") return "Weekdays";
  if (s === "6,7") return "Weekends";
  return [...new Set(days)].sort().map((d) => DAY_SHORT[d - 1]).join(", ");
}

function measure(g: FirstPlan["goal"]): string | null {
  if (!g.target_value) return null;
  if (g.goal_type === "one_time") return g.target_unit === "dollars" ? `$${g.target_value.toLocaleString("en-US")} target` : `${g.target_value} ${g.target_unit ?? ""}`.trim();
  return `${g.target_value} ${g.target_unit ?? "times"} a ${g.period ?? "week"}`;
}

const ASK_EXAMPLES = ["Help me plan my day", "What should I prioritize this week?", "How do I make this goal stick?"];
const noopSubscribe = () => () => {};

const WHEN = [
  { label: "Morning", time: "08:00" },
  { label: "Midday", time: "12:30" },
  { label: "Evening", time: "18:30" },
  { label: "Any time", time: null },
] as const;

export function Ascent({ initialStep, name: initialName, isGuest: guestAtStart = false }: { initialStep: number; name: string; isGuest?: boolean }) {
  // Stays true after they save at the summit, so the "saved" confirmation remains on screen.
  const [isGuest] = useState(guestAtStart);
  const [step, setStep] = useState(initialStep);
  const [name, setName] = useState(initialName);
  const [focus, setFocus] = useState<FocusKey[]>([]);
  const [text, setText] = useState("");
  const [timeline, setTimeline] = useState<TimelineKey>("90d");
  const [plan, setPlan] = useState<FirstPlan | null>(null);
  const [seenActions, setSeenActions] = useState<string[]>([]);
  const [editingAction, setEditingAction] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [action, setAction] = useState("");
  const [keepHabit, setKeepHabit] = useState(true);
  const [extras, setExtras] = useState<boolean[]>([]);
  const [saved, setSaved] = useState<{ goalId?: string; taskId?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [ask, setAsk] = useState("");
  const [pending, start] = useTransition();
  // When they'll do the first action (deciding when makes it far likelier to happen).
  const [when, setWhen] = useState<string | null>(null);
  // How long the climb took, shown at the summit (from Get Started).
  const startedAt = useRef<number | null>(null);
  const [took, setTook] = useState<number | null>(null);
  // When the first step lands in their calendar (set as the plan is saved).
  const [calAt, setCalAt] = useState<Date | null>(null);

  // Steps 4–5 need a drafted plan; without one (e.g. after a reload) go back to the goal.
  const shown = step >= 4 && step <= 5 && !plan ? 3 : step;
  const go = (n: number) => {
    setError(null);
    setStep(n);
  };

  const draft = () =>
    start(async () => {
      setError(null);
      // Show the work for a moment even when the plan comes back fast.
      const [res] = await Promise.all([draftFirstPlan({ focus, text, timeline }), new Promise((r) => setTimeout(r, 1700))]);
      if (!res.ok) return setError(res.error);
      setPlan(res.plan);
      setGoalTitle(res.plan.goal.title);
      setAction(res.plan.firstAction.title);
      setSeenActions([res.plan.firstAction.title]);
      setExtras(res.plan.alsoGoals.map(() => true));
      setEditingAction(false);
      go(4);
    });

  const another = () =>
    start(async () => {
      if (!plan) return;
      setError(null);
      const res = await anotherFirstAction({ focus, text, timeline, avoid: seenActions, planFocus: plan.focus, source: plan.source });
      if (!res.ok) return setError(res.error ?? "Couldn't get another suggestion. Please try again.");
      setPlan({ ...plan, firstAction: res.action });
      setAction(res.action.title);
      setSeenActions([...seenActions, res.action.title].slice(-6));
      setEditingAction(false);
    });

  const begin = () =>
    start(async () => {
      if (!plan) return go(3);
      const res = await beginAscent({
        goal: { ...plan.goal, title: goalTitle.trim() || plan.goal.title },
        alsoGoals: plan.alsoGoals.filter((_, i) => extras[i]),
        timeline,
        firstAction: action.trim(),
        firstActionTime: when,
        firstActionMinutes: action === plan.firstAction.title ? plan.firstAction.minutes : null,
        habit: keepHabit ? plan.habit : null,
        focus,
        intention: text,
        weeklyPriority: plan.weeklyPriority,
      });
      if (!res.ok) return setError(res.error ?? "Something went wrong. Please try again.");
      setSaved({ goalId: res.goalId, taskId: res.taskId });
      // The first step's slot: today at the time they chose if it's still ahead, otherwise tomorrow then (8 AM by default).
      const [h, m] = (when ?? "08:00").split(":").map(Number);
      const at = new Date();
      at.setHours(h, m, 0, 0);
      if (!when || at.getTime() < Date.now() + 15 * 60_000) at.setDate(at.getDate() + 1);
      setCalAt(at);
      if (startedAt.current != null) setTook(Math.round((performance.now() - startedAt.current) / 1000));
      go(6);
      if (res.error) setError(res.error);
    });

  const markDone = () =>
    start(async () => {
      if (!saved?.taskId) return;
      const res = await setTaskStatus(saved.taskId, "done");
      if (res.ok) setDone(true);
    });

  const firstName = name.trim().split(/\s+/)[0] ?? "";

  return (
    <div className="ascent relative min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)]">
      <AscentMap layout="tall" step={shown} className="sticky top-0 hidden h-dvh border-r border-hairline lg:block" />
      <div className="relative flex min-h-dvh flex-col">
      <header className="relative z-10 flex h-16 items-center justify-between px-5 sm:px-8">
        {shown > 0 && shown < 6 ? (
          <button type="button" onClick={() => go(shown - 1)} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[14px] text-muted hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden /> Back
          </button>
        ) : (
          <span className="w-14" />
        )}
        {shown > 0 ? <Wordmark className="h-[10px] text-muted" /> : <span />}
        <span className="w-14" />
      </header>
      <AscentMap layout="wide" step={shown} className="h-[132px] border-y border-hairline lg:hidden" />

      <main className={cn("relative z-10 mx-auto flex w-full flex-1 flex-col px-6 pb-10", shown === 2 || shown === 5 || shown === 6 ? "max-w-xl" : "max-w-md")}>
        <div key={shown} className="ascent-step flex flex-1 flex-col">
          {shown === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <MoonRing className="size-40">
                <ArovennaSymbol className="size-24 text-gold" />
              </MoonRing>
              <p className="mt-7 text-[12px] font-semibold uppercase tracking-[0.22em] text-gold-ink">The Ascent · From intention to action</p>
              <h1 className="type-display mt-4 text-[38px] leading-[1.05] sm:text-[44px]">
                Let&apos;s get your life moving in the <em>right direction.</em>
              </h1>
              <p className="mt-5 max-w-[40ch] text-[15px] leading-relaxed text-muted">
                {brand.name} helps you bring your goals, responsibilities and routines together, so you can spend less time figuring everything out and more time actually doing it.
              </p>
              <div className="mt-7 flex max-w-sm items-start gap-3 rounded-tile border border-line bg-surface/70 p-4 text-left backdrop-blur">
                <span className="brand-mark size-9 shrink-0" aria-hidden>
                  <ArovennaSymbol className="brand-mark-symbol" />
                </span>
                <p className="text-[14px] leading-relaxed">
                  I&apos;m your advisor. I&apos;ll learn what you&apos;re working toward and the life around it, then help you plan, follow through and adjust.
                </p>
              </div>
              <Primary
                onClick={() => {
                  startedAt.current = performance.now();
                  go(1);
                }}
                className="mt-9"
              >
                Get Started
              </Primary>
              <p className="mt-3 text-[13px] text-muted">About a minute. You can personalize more later.</p>
            </div>
          ) : null}

          {shown === 1 ? (
            <NameStep
              name={name}
              onDone={(n) => {
                setName(n);
                go(2);
              }}
            />
          ) : null}

          {shown === 2 ? (
            <Step title={firstName ? `What do you want help with most right now, ${firstName}?` : "What do you want help with most right now?"} subtitle="Choose any that matter. This sets your first priorities.">
              <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {FOCUS_OPTIONS.map((f) => {
                  const on = focus.includes(f.key);
                  const Icon = FOCUS_ICONS[f.key];
                  return (
                    <li key={f.key}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setFocus(on ? focus.filter((x) => x !== f.key) : [...focus, f.key])}
                        className={cn("ascent-choice flex min-h-14 w-full items-center gap-3 rounded-tile px-4 text-left text-[14px] font-medium", on && "ascent-choice-on")}
                      >
                        <Icon className="size-5 shrink-0" strokeWidth={1.6} aria-hidden />
                        <span className="flex-1">{f.label}</span>
                        {on ? <Check className="size-4 shrink-0" strokeWidth={2.5} aria-hidden /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Primary className="mt-auto" disabled={!focus.length} onClick={() => go(3)}>
                Continue
              </Primary>
            </Step>
          ) : null}

          {shown === 3 ? (
            <Step
              title={
                <>
                  What would you like to <em>accomplish?</em>
                </>
              } subtitle="Say it the way you'd say it to a friend. I'll turn it into something measurable.">
              <label htmlFor="intention" className="sr-only">
                What you&apos;d like to accomplish
              </label>
              <Textarea
                id="intention"
                value={text}
                maxLength={600}
                rows={3}
                autoFocus
                onChange={(e) => setText(e.target.value)}
                placeholder="e.g. I want to get in better shape, become more disciplined and start saving money."
                className="text-[16px]"
              />
              {!text.trim() ? (
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Examples">
                  {(focus.length ? focus : (["fitness", "finances", "habits"] as FocusKey[])).slice(0, 3).map((f) => (
                    <li key={f}>
                      <button type="button" onClick={() => setText(EXAMPLES[f])} className="ascent-choice rounded-full px-3 py-1.5 text-[13px]">
                        {EXAMPLES[f]}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="mb-2 mt-7 text-[13px] font-medium text-muted" id="timeline-label">
                By when?
              </p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="timeline-label">
                {TIMELINE_OPTIONS.map((t) => (
                  <button key={t.key} type="button" role="radio" aria-checked={timeline === t.key} onClick={() => setTimeline(t.key)} className={cn("ascent-choice h-10 rounded-full px-4 text-[13px] font-medium", timeline === t.key && "ascent-choice-on")}>
                    {t.label}
                  </button>
                ))}
              </div>
              <FormMessage>{error}</FormMessage>
              {pending ? (
                <div className="mt-6">
                  <PlanBuilding
                    items={[
                      focus.length ? `Your focus: ${focus.map((f) => FOCUS_OPTIONS.find((o) => o.key === f)?.label ?? f).join(", ")}` : "What you want help with",
                      "Your goal, in your own words",
                      `Your timeline: ${TIMELINE_OPTIONS.find((t) => t.key === timeline)?.label.toLowerCase() ?? "open"}`,
                      "A first step you can do today",
                      "A routine that fits a normal week",
                    ]}
                  />
                </div>
              ) : null}
              <Primary className="mt-auto" disabled={text.trim().length < 3 || pending} onClick={draft}>
                {pending ? (
                  <>
                    <span className="ascent-thinking" aria-hidden /> Thinking it through…
                  </>
                ) : (
                  <>
                    Continue <ArrowRight className="size-4" aria-hidden />
                  </>
                )}
              </Primary>
            </Step>
          ) : null}

          {shown === 4 && plan ? (
            <Step
              title={
                <>
                  Your <em>first action.</em>
                </>
              } subtitle="The best plans start with something you can actually do this week.">
              <Advisor>
                <p>
                  I&apos;ve framed your goal as <strong className="font-semibold">{plan.goal.title}</strong>
                  {measure(plan.goal) ? <span className="text-muted"> ({measure(plan.goal)})</span> : null}. Let&apos;s start with something manageable:
                </p>
              </Advisor>
              <div className="mt-4 rounded-tile border border-gold/50 bg-surface p-4 shadow-card" aria-live="polite">
                {editingAction ? (
                  <>
                    <label htmlFor="first-action" className="mb-1.5 block text-[13px] text-muted">
                      Your first action
                    </label>
                    <Input id="first-action" value={action} maxLength={200} autoFocus onChange={(e) => setAction(e.target.value)} />
                  </>
                ) : (
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                      <Check className="size-3.5" strokeWidth={3} aria-hidden />
                    </span>
                    <div>
                      <p className="text-[16px] font-semibold leading-snug">{action}</p>
                      {plan.firstAction.minutes && action === plan.firstAction.title ? <p className="mt-1 text-[13px] text-muted">About {plan.firstAction.minutes} minutes · added to today as a priority</p> : <p className="mt-1 text-[13px] text-muted">Added to today as a priority</p>}
                    </div>
                  </div>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={another} disabled={pending} className="ascent-choice inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium disabled:opacity-50">
                  <RefreshCw className={cn("size-3.5", pending && "animate-spin")} aria-hidden /> Suggest another
                </button>
                <button type="button" onClick={() => setEditingAction(!editingAction)} className="ascent-choice inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium">
                  <Pencil className="size-3.5" aria-hidden /> {editingAction ? "Done editing" : "Change it"}
                </button>
              </div>
              <fieldset className="mt-6">
                <legend className="text-[14px] font-medium">When will you do it today?</legend>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {WHEN.map((w) => (
                    <button
                      key={w.label}
                      type="button"
                      aria-pressed={when === w.time}
                      onClick={() => setWhen(w.time)}
                      className={cn("ascent-choice inline-flex h-10 items-center rounded-full px-4 text-[13px] font-medium", when === w.time && "ascent-choice-on")}
                    >
                      {w.label}
                      {w.time ? <span className="ml-1.5 text-muted">{formatTime12(w.time)}</span> : null}
                    </button>
                  ))}
                </div>
              </fieldset>
              <FormMessage>{error}</FormMessage>
              <Primary className="mt-auto" disabled={!action.trim() || pending} onClick={() => go(5)}>
                Accept <ArrowRight className="size-4" aria-hidden />
              </Primary>
            </Step>
          ) : null}

          {shown === 5 && plan ? (
            <Step
              title={
                <>
                  Your <em>starting plan.</em>
                </>
              } subtitle="Here's where we begin. You can change any of it later.">
              <div className="flex flex-col gap-3">
                <PlanCard label="Primary goal">
                  <Input aria-label="Primary goal" value={goalTitle} maxLength={120} onChange={(e) => setGoalTitle(e.target.value)} className="h-11 border-transparent bg-transparent px-0 text-[17px] font-semibold shadow-none focus:border-line" />
                  <p className="text-[13px] text-muted">
                    {[measure(plan.goal), TIMELINE_OPTIONS.find((t) => t.key === timeline)?.label].filter(Boolean).join(" · ")}
                  </p>
                  <ol className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
                    {plan.milestones.map((m, i) => (
                      <li key={m} className="flex items-start gap-2.5 text-[14px]">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-gold/60 text-[11px] font-semibold text-gold-ink">{i + 1}</span>
                        {m}
                      </li>
                    ))}
                  </ol>
                </PlanCard>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <PlanCard label="First action">
                    <p className="text-[15px] font-semibold leading-snug">{action}</p>
                    <p className="mt-1 text-[13px] text-muted">{when ? `Today at ${formatTime12(when)}` : "On today's plan"}</p>
                  </PlanCard>
                  <PlanCard label="Routine">
                    <p className={cn("text-[15px] font-semibold leading-snug", !keepHabit && "text-muted line-through")}>{plan.habit.title}</p>
                    <p className="mt-1 text-[13px] text-muted">
                      {dayList(plan.habit.days)} at {formatTime12(plan.habit.time)}, on your Today page
                    </p>
                    <label className="mt-2 inline-flex min-h-8 items-center gap-2 text-[13px]">
                      <input type="checkbox" checked={keepHabit} onChange={(e) => setKeepHabit(e.target.checked)} className="size-4 accent-[var(--accent)]" /> Add this routine
                    </label>
                  </PlanCard>
                </div>
                <PlanCard label="This week's priority">
                  <p className="text-[15px] leading-snug">{plan.weeklyPriority}</p>
                </PlanCard>
                {plan.alsoGoals.length ? (
                  <PlanCard label="Also on your mind">
                    <ul className="flex flex-col gap-1">
                      {plan.alsoGoals.map((g, i) => (
                        <li key={g.title}>
                          <label className="flex min-h-9 items-center gap-2.5 text-[14px]">
                            <input type="checkbox" checked={extras[i] ?? false} onChange={(e) => setExtras(extras.map((x, j) => (j === i ? e.target.checked : x)))} className="size-4 accent-[var(--accent)]" />
                            <span className="flex-1">{g.title}</span>
                            {measure(g) ? <span className="text-[12px] text-muted">{measure(g)}</span> : null}
                          </label>
                        </li>
                      ))}
                    </ul>
                  </PlanCard>
                ) : null}
                <Advisor>
                  <p className="font-semibold">Why this plan</p>
                  <p className="mt-1 text-muted">{plan.why}</p>
                  <p className="mt-3 font-semibold">How I&apos;ll help</p>
                  <ul className="mt-1 flex flex-col gap-1 text-muted">
                    {plan.support.map((s) => (
                      <li key={s} className="flex gap-2">
                        <span className="mt-2 size-1 shrink-0 rounded-full bg-gold" aria-hidden />
                        {s}
                      </li>
                    ))}
                  </ul>
                </Advisor>
              </div>
              <FormMessage>{error}</FormMessage>
              <p className="mt-6 text-center text-[13px] text-muted">
                Your first step: <span className="font-medium text-foreground">{action}</span>
              </p>
              <HoldToCommit className="mt-3" onCommit={begin} disabled={!action.trim()} pending={pending} label="Hold to begin" />
            </Step>
          ) : null}

          {shown === 6 ? (
            <div className="flex flex-1 flex-col pt-4">
              <div className="flex items-center gap-3">
                <span className="celebrate-bloom flex size-14 shrink-0 items-center justify-center rounded-full shadow-[0_0_40px_-10px_var(--gold)] ring-1 ring-gold">
                  <svg viewBox="0 0 24 24" className="celebrate-check size-7 text-gold" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
                  </svg>
                </span>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.22em] text-gold-ink">Summit reached · your first win</p>
                  <p className="type-num mt-1 text-[13px] text-muted">
                    {(CAMPS[6].altitude - CAMPS[0].altitude).toLocaleString("en-US")} m climbed{took != null ? ` in ${Math.floor(took / 60)}:${String(took % 60).padStart(2, "0")}` : ""}
                  </p>
                </div>
              </div>
              <h1 className="type-display mt-5 text-[38px] leading-[1.05]">{firstName ? (
                  <>
                    Welcome, <em>{firstName}.</em>
                  </>
                ) : (
                  "Welcome."
                )}</h1>
              <Advisor className="mt-5">
                <p>We&apos;ve established where you want to go. Now let&apos;s work on getting there.</p>
                <p className="mt-2">I&apos;ll help you organize your time, keep track of your progress and adjust when life doesn&apos;t go according to plan.</p>
              </Advisor>

              {plan ? (
                <div className="mt-4 rounded-tile border border-line bg-surface p-4 shadow-card">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">Your goal</p>
                  <p className="mt-1 text-[16px] font-semibold">{goalTitle.trim() || plan.goal.title}</p>
                  <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
                    <button
                      type="button"
                      onClick={markDone}
                      disabled={!saved?.taskId || done || pending}
                      aria-pressed={done}
                      aria-label={done ? "First action done" : "Mark your first action done"}
                      className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors", done ? "border-transparent bg-accent text-accent-foreground" : "border-line hover:border-gold")}
                    >
                      {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
                    </button>
                    <div>
                      <p className={cn("text-[15px] font-medium", done && "text-muted line-through")}>{action}</p>
                      <p className="text-[12px] text-muted">{done ? "Done. That's the climb begun." : "Today's first action. Already done it? Check it off."}</p>
                    </div>
                  </div>
                </div>
              ) : null}
              <FormMessage>{error}</FormMessage>

              {isGuest ? (
                <div className="mt-4">
                  <SaveClimb />
                </div>
              ) : null}

              {calAt && !done ? (
                <div className="mt-4 flex flex-col gap-3">
                  <CalendarHold title={action} at={calAt} minutes={action === plan?.firstAction.title ? (plan?.firstAction.minutes ?? 30) : 30} />
                  <InstallHint />
                </div>
              ) : (
                <div className="mt-4">
                  <InstallHint />
                </div>
              )}

              <form action={completeOnboarding} className="mt-6">
                <label htmlFor="first-ask" className="mb-2 block text-[13px] font-medium text-muted">
                  Ask your advisor anything
                </label>
                <div className="flex gap-2">
                  <Input id="first-ask" name="ask" value={ask} maxLength={500} onChange={(e) => setAsk(e.target.value)} placeholder="e.g. Help me plan my day" className="h-12" />
                  <button type="submit" disabled={!ask.trim()} aria-label="Ask" className="ascent-orb flex size-12 shrink-0 items-center justify-center rounded-full disabled:opacity-40">
                    <ArrowRight className="size-5" aria-hidden />
                  </button>
                </div>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {ASK_EXAMPLES.map((q) => (
                    <li key={q}>
                      <button type="button" onClick={() => setAsk(q)} className="ascent-choice rounded-full px-3 py-1.5 text-[13px]">
                        {q}
                      </button>
                    </li>
                  ))}
                </ul>
              </form>
              <form action={completeOnboarding} className="mt-auto pt-8">
                <Primary type="submit" className="mt-0">
                  Go to my home <ArrowRight className="size-4" aria-hidden />
                </Primary>
              </form>
              <p className="mt-3 text-center text-[13px] text-muted">
                {isGuest ? "Not ready to save? You can do it later from the top of your home." : "Routines, calendar, health, finances and check-ins can be set up anytime."}
              </p>
            </div>
          ) : null}
        </div>

      </main>
      </div>
    </div>
  );
}

function Step({ title, subtitle, children }: { title: React.ReactNode; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-1 flex-col pt-6">
      <h1 className="type-display text-[34px] leading-[1.06]">{title}</h1>
      {subtitle ? <p className="mt-3 text-[15px] leading-relaxed text-muted">{subtitle}</p> : null}
      <div className="mt-7 flex flex-1 flex-col">{children}</div>
    </section>
  );
}

function Advisor({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-3 rounded-tile border border-line bg-surface/80 p-4 text-[14px] leading-relaxed backdrop-blur", className)}>
      <span className="brand-mark size-8 shrink-0" aria-hidden>
        <ArovennaSymbol className="brand-mark-symbol" />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function PlanCard({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="rounded-tile border border-line bg-surface p-4 shadow-card">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-ink">{label}</h2>
      <div className="mt-1.5">{children}</div>
    </section>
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

function NameStep({ name, onDone }: { name: string; onDone: (name: string) => void }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(saveName, { ok: false });
  const [value, setValue] = useState(name);
  const tz = useSyncExternalStore(noopSubscribe, () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? "", () => "");
  const handled = useRef<ActionResult | null>(null);
  useEffect(() => {
    if (state.ok && handled.current !== state) {
      handled.current = state;
      onDone(value);
    }
  }, [state, onDone, value]);
  return (
    <form action={action} className="flex flex-1 flex-col pt-6" noValidate>
      <h1 className="type-display text-[38px] leading-[1.05]">First, what should I call you?</h1>
      <p className="mt-3 text-[15px] text-muted">So your advisor knows who it&apos;s talking to.</p>
      <input type="hidden" name="onboarding" value="1" />
      <input type="hidden" name="timezone" value={tz} />
      <Input
        className="mt-7 h-14 text-[17px]"
        name="display_name"
        aria-label="Your name"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoComplete="given-name"
        autoFocus
        maxLength={80}
        placeholder="First name or nickname"
      />
      <FormMessage>{state.ok ? null : (state.fieldErrors?.display_name ?? state.error)}</FormMessage>
      <Primary type="submit" disabled={pending || !value.trim()} className="mt-auto">
        {pending ? "Saving…" : "Continue"}
      </Primary>
    </form>
  );
}
