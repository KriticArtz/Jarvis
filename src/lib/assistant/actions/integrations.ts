import "server-only";
import { z } from "zod";
import { loadCalendar } from "@/lib/integrations/calendar/context";
import { CALENDAR_SYNC_DAYS } from "@/lib/integrations/calendar/types";
import { loadFitnessSummary } from "@/lib/integrations/fitness/store";
import { combineDays, loadHealthEntries } from "@/lib/health/entries";
import { addDays } from "@/lib/time";
import { resolveDate } from "./dates";
import { J, zDateInput } from "./schema";
import { fail, info, type ToolDefinition } from "./types";

/**
 * Read-only integration tools. Calendar is read-only by design (no write
 * tools exist), and fitness data is only fetched when the model decides a
 * request needs it — it is never placed in the context up front.
 */

// --- list_calendar_events -------------------------------------------------------

const listCalendarInput = z.object({
  from_date: zDateInput.nullable(),
  days: z.number().int().min(1).max(14),
});

export const listCalendarEvents: ToolDefinition<typeof listCalendarInput> = {
  name: "list_calendar_events",
  description:
    "Read the user's connected calendar for a date range, e.g. to see how busy tomorrow or next week is. Returns event ids. Use the calendar write tools (with the user's OK) to change events.",
  parameters: J.object({
    from_date: J.nullable(J.string("Start date: today, tomorrow or YYYY-MM-DD. Null = today.")),
    days: J.integer("Number of days to include, 1–14."),
  }),
  input: listCalendarInput,
  risk: "read",
  runningLabel: () => "Checking your calendar…",
  async execute(ctx, args) {
    const from = resolveDate(args.from_date ?? "today", ctx.today);
    if (!from.ok) return fail("invalid_input", `That start date is ${from.reason}.`);
    const daysAhead = (Date.parse(`${from.date}T00:00:00Z`) - Date.parse(`${ctx.today}T00:00:00Z`)) / 86_400_000;
    if (daysAhead < 0 || daysAhead + args.days > CALENDAR_SYNC_DAYS) {
      return fail("invalid_input", `I can see today through the next ${CALENDAR_SYNC_DAYS} days of the calendar.`);
    }
    const calendar = await loadCalendar(ctx.db, ctx.userId, { tz: ctx.timezone, from: from.date, days: args.days });
    if (!calendar) return info("No calendar is connected. The user can connect Google Calendar in Settings.", { connected: false });
    const total = calendar.days.reduce((n, d) => n + d.events.length, 0);
    return info(total ? `Found ${total} calendar event${total === 1 ? "" : "s"}.` : "No calendar events in that range.", {
      connected: true,
      provider: calendar.provider,
      days: calendar.days,
    });
  },
};

// --- get_fitness_summary ----------------------------------------------------------

const fitnessInput = z.object({ days: z.number().int().min(1).max(30) });

export const getFitnessSummary: ToolDefinition<typeof fitnessInput> = {
  name: "get_fitness_summary",
  description:
    "Daily activity aggregates (steps, active energy, distance, sleep) and workouts from the user's connected fitness source, plus sleep, activity and recovery they logged by hand, for the last N days. Only call this when the request needs health or activity data. Never use it to diagnose or give medical advice.",
  parameters: J.object({ days: J.integer("How many recent days, 1–30.") }),
  input: fitnessInput,
  risk: "read",
  runningLabel: () => "Checking your activity…",
  async execute(ctx, args) {
    const from = addDays(ctx.today, -(args.days - 1));
    const [summary, entries] = await Promise.all([
      loadFitnessSummary(ctx.db, ctx.userId, { tz: ctx.timezone, today: ctx.today, days: args.days }),
      loadHealthEntries(ctx.db, ctx.userId, from).catch(() => []),
    ]);
    if (!summary && !entries.length) {
      return info("No health data yet: no fitness source is connected (Apple Health and Health Connect arrive with the mobile apps) and nothing was logged by hand.", { connected: false });
    }
    const range = Array.from({ length: args.days }, (_, i) => addDays(from, i));
    const days = combineDays(range, summary?.days ?? [], entries).map((d) => ({
      date: d.date,
      sleepHours: d.sleepHours ? { value: d.sleepHours.value, source: d.sleepHours.source } : null,
      steps: d.steps ? { value: d.steps.value, source: d.steps.source } : null,
      activeMinutesLogged: d.activeMinutes,
      energy1to5: d.energy,
      stress1to5: d.stress,
    }));
    const sources = [...(summary?.sources ?? []), ...(entries.length ? ["logged by the user"] : [])].join(" and ");
    return info(`Health data (${sources}) for ${from} to ${ctx.today}.`, { connected: Boolean(summary), sources, days, workouts: summary?.workouts ?? [], totals: summary?.totals ?? null });
  },
};
