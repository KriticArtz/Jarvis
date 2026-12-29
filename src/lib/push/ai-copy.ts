import "server-only";
import { completeJSON } from "@/lib/ai/chat";
import type { AssistantPersona } from "@/lib/personalization";

/**
 * The advisor writes the morning and evening check-in pushes in its own
 * voice, from the person's real day (their next step, what they finished,
 * their goals). The template from schedule.ts is always the fallback: no AI
 * key, a blocked spending cap, an error, or anything that doesn't fit a
 * notification. About $0.0005 a message.
 */
export interface CheckInFacts {
  kind: "morning_checkin" | "evening_checkin";
  persona: AssistantPersona;
  name: string | null;
  weekday: string;
  nextStep: string | null;
  planned: number;
  completed: number;
  goals: string[];
}

const TONE: Record<string, string> = {
  supportive: "warm and encouraging",
  professional: "calm, structured and concise",
  tough_love: "direct and challenging, never harsh",
  direct: "direct and brief",
  motivational: "energetic and upbeat",
};

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "body"],
  properties: { title: { type: "string" }, body: { type: "string" } },
} as const;

export const TITLE_MAX = 50;
export const BODY_MAX = 170;

/** Accept the model's copy only if it fits a notification. */
export function fitCopy(c: { title?: unknown; body?: unknown } | null): { title: string; body: string } | null {
  if (!c || typeof c.title !== "string" || typeof c.body !== "string") return null;
  const title = c.title.trim().replace(/\s+/g, " ");
  const body = c.body.trim().replace(/\s+/g, " ");
  if (!title || !body || title.length > TITLE_MAX || body.length > BODY_MAX) return null;
  return { title, body };
}

export function checkInPrompt(f: CheckInFacts): string {
  const day =
    f.kind === "morning_checkin"
      ? `It's ${f.weekday} morning. Their next step today: ${f.nextStep ? `"${f.nextStep}"` : "nothing planned yet"}. Tasks planned today: ${f.planned}.`
      : `It's ${f.weekday} evening. They finished ${f.completed} of ${f.planned} planned tasks today.${f.nextStep ? ` Still open: "${f.nextStep}".` : ""}`;
  return [
    `You are ${f.persona.name}, a personal advisor in the Arovenna app. Write one push notification to ${f.name ?? "the person"}.`,
    `Tone: ${TONE[f.persona.personality] ?? "warm and encouraging"}.`,
    day,
    f.goals.length ? `Their goals: ${f.goals.map((g) => `"${g}"`).join(", ")}.` : "They haven't set a goal yet.",
    f.kind === "morning_checkin"
      ? "Aim: get them to start the one next step today (or, with nothing planned, open the app and choose one). Make starting feel small."
      : "Aim: help them close the day: notice what they did, and make tomorrow's first step easy. No guilt.",
    `Title: at most ${TITLE_MAX} characters. Body: one or two short sentences, at most ${BODY_MAX} characters. Plain text, no emoji, no hashtags, no quotes around the whole thing.`,
    "Use only the facts above. Never invent numbers, streaks or events.",
  ].join("\n");
}

export async function writeCheckIn(f: CheckInFacts, userId: string): Promise<{ title: string; body: string } | null> {
  const out = await completeJSON<{ title: string; body: string }>([{ role: "user", content: checkInPrompt(f) }], "push_check_in", SCHEMA, { userId, feature: "push_check_in" }, 800);
  return fitCopy(out);
}
