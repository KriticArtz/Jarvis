# Arovenna

Arovenna (formerly Jarvis) is a personal AI accountability assistant: it knows your goals, helps you plan your time, and keeps you accountable. (Formerly "LifePilot" — some technical identifiers such as the npm package name and the local Supabase `project_id` keep that name. Each user can also give their own assistant a personal name; see [Personalization](#personalization) and [Rebranding](#rebranding).)

Built with Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Supabase (Auth + Postgres with Row Level Security) and the OpenAI API. It deploys to Vercel. The SMS architecture is designed for Twilio.

---

## Quick start

```bash
npm install
cp .env.example .env.local      # then fill in the values (see below)
npm run dev                     # http://localhost:3000
```

The app needs a Supabase project. OpenAI and Twilio are optional; without them the app runs in clearly labelled demo/test modes.

## Environment variables

Every variable is documented in [`.env.example`](.env.example).

| Variable | Required | Where to get it | Exposed to browser? |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase → Project Settings → API | yes (public) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | ✅ | Supabase → API keys | yes (safe: RLS-restricted) |
| `NEXT_PUBLIC_APP_URL` | recommended | Your site origin (`http://localhost:3000` locally) | yes |
| `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) | for SMS | Supabase → API keys (secret) | **never** |
| `OPENAI_API_KEY` | for AI | platform.openai.com → API keys | **never** |
| `OPENAI_MODEL` | no (default `gpt-6-luna`; retired `gpt-5*` values are upgraded automatically) | any Responses API model with JSON-schema output | no |
| `SMS_MODE` | no (default `test`) | `test` / `live` / `disabled` | no |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | for live SMS | Twilio Console → Account Info | **never** |
| `TWILIO_PHONE_NUMBER` (alias `TWILIO_FROM_NUMBER`) or `TWILIO_MESSAGING_SERVICE_SID` | for live SMS | Twilio Console → Phone Numbers / Messaging | no |
| `TWILIO_WEBHOOK_BASE_URL` | for SMS via a tunnel | your ngrok URL, e.g. `https://abc123.ngrok-free.app` (defaults to `NEXT_PUBLIC_APP_URL`) | no |
| `CRON_SECRET` | for scheduled SMS | `openssl rand -hex 32` | no |
| `PHONE_VERIFICATION_MODE` | no (default `off`) | `off` / `test` (`test` works in development only) | no |
| `REQUIRE_PHONE_VERIFICATION` | no (default `false`) | `true` = only verified numbers can send or receive texts | no |
| `PHONE_VERIFICATION_SECRET` | when verification is on | `openssl rand -hex 32` | **never** |
| `OPENAI_PRICING_JSON` | no | USD per 1M tokens, overrides the built-in reference prices | no |
| `ERROR_WEBHOOK_URL` | no | any endpoint that accepts JSON POSTs (e.g. a Slack/Discord webhook) | **never** |
| `LOG_FORMAT` | no | `json` (production default) / `pretty` | no |

Secrets are read only in `src/lib/env.ts`, which imports `server-only`, so the build fails if client code ever imports it.

## Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the schema, using either option:
   - **SQL editor:** paste and run each file in [`supabase/migrations/`](supabase/migrations) in filename order (initial schema, production safety, assistant actions, personalization, appearance mode, integrations).
   - **CLI:** `npx supabase link --project-ref <ref>` then `npx supabase db push`.
3. **Auth → URL Configuration:**
   - Site URL: `http://localhost:3000` (and your production URL later).
   - Redirect URLs: add `http://localhost:3000/**` and `https://<your-domain>/**`.
4. **Auth → Providers → Email:** email/password is on by default. With "Confirm email" enabled, users confirm through a link that lands on `/auth/callback`. With it disabled, signup goes straight to onboarding.
5. Copy the URL and keys into `.env.local`.

**Local Supabase (optional):** `supabase/config.toml` is included, so `npx supabase start` (requires Docker) followed by `npx supabase db reset` gives you a local stack. The CLI prints the local URL and keys. Auth emails appear in Mailpit at http://localhost:54324.

### Database overview

| Table | Purpose |
| --- | --- |
| `profiles` | Name, phone, **timezone**, wake/sleep, work/school hours, assistant name / personality / color theme / appearance mode (null = default), onboarding state. Created automatically on signup. |
| `recurring_commitments` | Fixed blocks the planner must never schedule over. |
| `goals` | Recurring ("4×/week") and one-time ("save $300") goals, with priority, rank and status. |
| `goal_progress` | Append-only progress log (manual, from completed tasks, and later from SMS). |
| `habits` (view) | Recurring goals. A view, so a dedicated table can replace it later without touching callers. |
| `tasks` | Per-day tasks, optionally tied to a goal or an accepted plan. |
| `daily_plans` | AI/rule-generated proposals and whether they were accepted. |
| `daily_check_ins` | Morning intention / evening reflection (app or SMS). |
| `daily_insights` | Cached dashboard insight (one per day). |
| `weekly_reviews` | Computed stats + AI summary. |
| `conversations`, `conversation_messages` | Chat history, with a rolling summary per conversation. |
| `user_memories` | Durable facts the assistant should always know. |
| `notification_preferences` | Explicit SMS consent (timestamp + exact text), schedule and quiet hours. |
| `notifications` | Outbound message log (with a dedupe key). Server-written only. |
| `inbound_messages` | Raw inbound SMS log. Server-written only. |

**Security.** Every user table has RLS enabled and users can only reach their own rows. Restrictive policies stop anyone from linking rows to another user's goals, plans or conversations. Column grants stop users from setting `phone_verified_at` themselves. The `anon` role has no table access. `notifications` and `inbound_messages` can only be written by the service role on the server.

To validate the migration and RLS policies against a throwaway local Postgres (no Supabase or Docker needed):

```bash
npm run db:verify
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint (Next + React Compiler rules) |
| `npm run typecheck` | Route type generation + `tsc` |
| `npm test` | Vitest unit tests |
| `npm run db:verify` | Apply migrations + RLS isolation tests on a temporary Postgres |
| `npm run test:integration` | Assistant-action tests against a running local Supabase (see Assistant actions) |
| `npm run check` | lint + typecheck + tests |
| `npm run mock:openai` | Scripted mock of the OpenAI Responses API for tests (see [docs/assistant-testing.md](docs/assistant-testing.md)) |
| `node scripts/simulate-inbound-sms.mjs "+1…" "text"` | Send a signed fake Twilio webhook to the local server |

## Deploying to Vercel

1. **Supabase (production project):**
   - Run the migration (see [Supabase setup](#supabase-setup)).
   - **Authentication → URL Configuration:** set Site URL to `https://<your-domain>` and add `https://<your-domain>/**` to Redirect URLs.
   - **For the shareable demo:** turn on **Authentication → Sign In / Providers → Anonymous sign-ins**. Optionally enable CAPTCHA under Attack Protection to limit abuse.
2. **Vercel:** click "Add New… → Project", import the GitHub repo, and keep the defaults (Framework: Next.js, build `next build`). Under **Settings → Environment Variables** (Production), add:
   - `NEXT_PUBLIC_APP_URL=https://<your-domain>`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`)
   - `CRON_SECRET`
   - For SMS: `SMS_MODE=live`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` (or `TWILIO_MESSAGING_SERVICE_SID`)
3. Deploy, then point Twilio's incoming-message webhook at `https://<your-domain>/api/sms/inbound` (see [Twilio setup](#twilio-setup)).
4. **Scheduled check-ins are not scheduled on Vercel right now.** Vercel Hobby only allows once-a-day crons, and the dispatcher needs to run every 15 minutes, so `vercel.json` has no cron. Everything else works: manual **Settings → Send a check-in now**, two-way SMS and the webhook. To turn automatic check-ins on, either upgrade to Vercel Pro and add `"crons": [{ "path": "/api/cron/dispatch", "schedule": "*/15 * * * *" }]` to `vercel.json`, or have any external scheduler (e.g. cron-job.org, GitHub Actions) call `GET https://<your-domain>/api/cron/dispatch` every 15 minutes with the header `Authorization: Bearer <CRON_SECRET>`.
5. Share `https://<your-domain>/demo`.
   - Guests ("Start your climb") and demo visitors are anonymous users. Abandoned ones (no email, unused for 30 days) are deleted daily by the pg_cron job `cleanup-abandoned-guests` (migration `20261224020000_cleanup_abandoned_guests.sql`).
   - Preview deployments only work if the Supabase and OpenAI variables above are also enabled for **Preview** in Vercel; otherwise every signed-in page returns a server error.
6. **Real-model acceptance on a Preview** (before shipping Assistant changes): see [docs/assistant-testing.md](docs/assistant-testing.md#2-real-model-acceptance-on-a-vercel-preview). It covers a separate Preview database, the Preview-only environment variables, and the ten-scenario checklist.

---

## What works in this version

- **Landing page** with the requested messaging and a "How it works" section.
- **Auth:** sign up, log in, log out, forgot/reset password, and the email confirmation callback. The proxy (`src/proxy.ts`, Next 16's replacement for middleware) refreshes sessions and redirects signed-out users to `/login`. The authenticated layout sends users to `/onboarding` until it's finished. Redirects after login are restricted to same-site paths.
- **Onboarding (6 steps):** name (timezone auto-detected), multiple goals (with example templates, any category), schedule (every field skippable) plus recurring commitments, goal ranking, **"Your AI"** (name your assistant + pick its personality), and phone number with explicit, unchecked-by-default SMS consent (skippable). Progress is saved per step, so users can resume.
- **Goals:** create, edit, pause/resume, archive, complete and delete. Recurring goals are per day/week/month, one-time goals can have a due date, and each goal has a priority, a ranking, free-form units, progress history and manual logging. Completing a task linked to a goal logs progress automatically: minutes/hours use the task duration and "times" counts one; other units such as dollars are logged manually.
- **Dashboard:** greeting in the user's timezone, date, priorities, other tasks (check off, skip, delete, add), goal progress bars with pace ("behind", "on track"), the day's AI insight (loaded after the page renders and cached per day), a morning/evening check-in, and prominent "Chat with Assistant" and "Plan my day" buttons.
- **AI assistant:** streaming chat with saved conversations and history. Each call receives:
  - a **structured context** rebuilt from the database: goals with live progress and pace, schedule, today's commitments, free windows and remaining minutes, today's tasks, check-ins, the last 7 days, the last weekly review, and remembered facts;
  - only the **last 12 messages**, plus a **rolling summary** of older messages and summaries of recent other conversations.

  The full history is never sent. The system prompt states exactly what the assistant can and cannot do. Requests are rate-limited per user.
- **Daily planning:** computes free windows from wake/sleep, work hours, commitments and already-timed tasks, and never plans in the past. If waking hours are unknown and the user gives no availability, it asks instead of inventing a schedule. The AI returns structured JSON, which the code then validates: items that overlap a commitment, fall outside free time, overlap each other, exceed available time, or reference goals/tasks the user doesn't own are dropped with a visible explanation. Users can edit, add, remove, accept or discard the plan. Accepting creates tasks (or schedules existing ones).
- **Weekly review:** stats computed only from stored rows — completed, missed (a past day left undone), skipped and still-open tasks, priorities, per-goal amount vs. target, habit consistency, and completion by time of day. The AI summary receives only those numbers and is told not to add any. You can browse previous weeks.
- **Settings:** **Your AI** (assistant name, personality, theme), profile and timezone, schedule and commitments, phone/SMS consent, message schedule and quiet hours, a test message, a log of recent messages, "things to remember", and log out.
- **SMS architecture**, described in the next section.

### Demo / test modes (when credentials are missing)

| Missing | Behaviour |
| --- | --- |
| `OPENAI_API_KEY` | Chat says clearly that AI isn't configured and only reflects your stored data. Plans come from a deterministic rule-based planner (ranked goals into free windows, ≤70% of free time). Insights and weekly summaries are generated from the numbers without AI. All of these are labelled in the UI. |
| Twilio credentials (or `SMS_MODE=test`) | Messages go through the same pipeline but are stored with status `test` and **never sent**. Settings shows them as "test — not sent". |
| `SUPABASE_SERVICE_ROLE_KEY` | Core app works. Sending, recording messages, cron dispatch and the SMS webhook are unavailable, and the UI says so. |

## Personalization

Each user names their own assistant (e.g. "Nova") and picks how it talks — **Supportive, Direct, Motivational, Tough Love or Professional** — plus one of six color themes (**Ocean** default, Midnight, Violet, Rose, Emerald, Warm Light) and, independently, an appearance mode (**Light / Dark / System**). The product keeps its own name (`brand.name`); the assistant's name is per user.

- Stored on `profiles` (`assistant_name`, `assistant_personality`, `theme`, `appearance`; migrations `20261003000000_personalization.sql` and `20261004000000_appearance_mode.sql`). Null means "use the default", so existing and demo users need nothing. The older `accountability_style` column is still read as a fallback (gentle/balanced → Supportive, direct → Direct).
- Read everywhere through `resolvePersonalization()` / `personaFrom()` in `src/lib/personalization.ts`, which validates values and applies defaults. The persona is part of the AI context, so it reaches chat, SMS replies, planning, the daily note and weekly reviews; scheduled texts use it too. Personality only sets tone — the system prompt states it never overrides truthfulness, safety or the action rules.
- Themes only override CSS tokens: `data-mode` (light/dark/system) selects the neutral palette and `data-theme` the accent, with a light and a dark variant per theme (`globals.css`). Both are server-rendered on the app shell, so the first paint is correct. A user who hasn't picked a mode keeps their theme's original look (Midnight dark, Warm Light light, others follow the OS). To add a theme: its light + dark blocks there, an entry in `THEMES` / `THEME_OPTIONS`, and the DB check constraint.

## Integrations (calendar + fitness)

- **Google Calendar:** Settings → Integrations → Connect. OAuth with PKCE and `state`, scope `calendar.events` (events only), primary calendar. Tokens are encrypted server-side and never reach the browser. Events are fixed constraints for chat, planning, the Today screen and weekly reviews. The **Calendar** page (day/week/month, mobile agenda) can create, edit, move and delete events; the assistant can too, but only after the user confirms each change (Confirm/Cancel in the chat). Older read-only connections keep syncing and show "Reconnect to enable editing". Includes Sync now and Disconnect (revokes access at Google and deletes synced events). See `docs/integrations.md`.
- **Apple Health and Health Connect:** read by the Arovenna mobile app in `mobile/` (Expo, iOS + Android; read-only: steps, active energy, distance, sleep, workouts) and synced to `/api/integrations/fitness/*`. Settings → Integrations → Health & Fitness shows each source's status (Not connected / Syncing / Connected / Needs attention). A website can't read either platform, so the web never fakes a connection. See `mobile/README.md`.
- **Apple Calendar:** needs a native app; not built yet.
- Full details, the security model and the native-app contract: [`docs/integrations.md`](docs/integrations.md). Migration: `20261005000000_integrations.sql`. Env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `INTEGRATIONS_ENCRYPTION_KEY`.

## Assistant actions (tools)

The assistant can make changes in chat and by SMS, through an explicit list of server-side tools. It has no database access of its own and cannot run SQL.

| Area | Tools | Needs the user's OK? |
| --- | --- | --- |
| Tasks | `create_task`, `complete_task`, `reschedule_task` (another day or within today), `cancel_task` (skip/delete), `list_tasks` | only `cancel_task` |
| Goals | `create_goal`, `update_goal`, `set_goal_status` (pause/resume/complete), `delete_goal`, `record_progress`, `get_goal_progress` | `delete_goal`; `update_goal` only when the target, unit, period or due date changes |
| Memory | `save_memory`, `update_memory`, `delete_memory` | only `delete_memory` |
| Planning | `replan_today`: rebuilds or rearranges today, optionally around a new constraint | always |
| Confirmation | `confirm_action`, `decline_action` | — |

**How it works** (`src/lib/assistant/actions/`, `src/lib/ai/agent.ts`):
1. The model receives strict JSON-schema tool definitions. No tool accepts a user id.
2. The model's arguments are validated with Zod on the server.
3. Every query filters by the user id from the session. For SMS, that's the verified sender, not a value from the model.
4. Changes that need confirmation are stored as a proposal in `assistant_actions`. A proposal only runs if the user approves it in a later message of the same conversation, before it expires (30 minutes), and only once. It runs with the stored arguments.
5. Every change, successful or failed, is recorded in `assistant_actions`, which is owner-readable and can't be deleted by the user.
6. The chat stream carries `{"t":"action"}` events, which the UI shows as small status chips.
7. If every attempted change failed but the reply still claims success, the server appends a correction.

**Tests:** see [docs/assistant-testing.md](docs/assistant-testing.md) for the mock model and the real-model acceptance checklist. `npm test` covers the unit tests. `npm run test:integration` runs every tool against a local Supabase stack with real RLS. It needs `supabase start`, plus `INTEGRATION_SUPABASE_PUBLISHABLE_KEY` and `INTEGRATION_SUPABASE_SECRET_KEY` set to the local keys.

## Privacy, safety and operations

- **Legal pages:** `/privacy` and `/terms` are public and linked from signup, the SMS consent step, Settings, the landing page, the demo page and the auth screens. **Before launch**, fill in `brand.legal` in `src/config/brand.ts` (legal entity name, privacy email, governing law) and `brand.supportEmail`, and have the text reviewed by a lawyer.
- **Account deletion:** go to Settings → Privacy & data → Delete account. You must type `DELETE` and re-enter your password. Deleting the auth user cascades to every user table, including inbound texts, usage records and verifications; `supabase/tests/rls_test.sql` verifies this. Deletion requires `SUPABASE_SERVICE_ROLE_KEY`. Demo accounts use Reset instead.
- **Phone verification (foundation):** the `phone_verifications` table is server-only, and codes are stored only as HMAC hashes. A code expires after 10 minutes, allows 5 attempts, and you can request 5 codes per hour. Changing the phone number automatically clears its verification. `PHONE_VERIFICATION_MODE=test` shows the code on screen for local development and is disabled in production. `REQUIRE_PHONE_VERIFICATION=true` enforces verification for outbound texts, inbound attribution and the scheduler. A production provider (Twilio Verify) plugs into `src/lib/verification/provider.ts`.
- **AI usage tracking:** every OpenAI request, including failures and empty replies, is written to `ai_usage_events`. Each row has the user, feature, model, input/cached/output/reasoning tokens, estimated cost, latency, OpenAI request ID and error code. The table is server-only. Costs come from a reference price table (`src/lib/ai/pricing.ts`), so **verify prices** and override them with `OPENAI_PRICING_JSON`. Example query:

  ```sql
  select date_trunc('day', created_at) as day, feature, count(*) as requests,
         sum(total_tokens) as tokens, sum(estimated_cost_usd) as est_usd
  from ai_usage_events group by 1, 2 order by 1 desc, 2;
  ```
- **Logging and errors:** `src/lib/observability/log.ts` writes structured logs and redacts emails, phone numbers, keys, tokens and JWTs. It outputs JSON lines in production, so you can filter Vercel logs by `scope`. Unhandled server errors are captured by `src/instrumentation.ts` (`onRequestError`). Errors are also sent to `ERROR_WEBHOOK_URL` if you set it, or to any reporter registered with `registerErrorReporter()`.

## Shareable demo mode (`/demo`)

Send people **`https://<your-domain>/demo`**. They tap "Start the demo" (their name is optional), land on a fully populated dashboard, and can use every screen: chat with the real AI, plan the day, check off tasks, read the weekly review and browse goals. A banner on every screen offers **Reset** and **Create your own Arovenna**, which ends the demo session and opens signup.

**How isolation works**
- Each demo visitor becomes a separate **Supabase anonymous user**. This is a real `auth.users` row with `is_anonymous = true` in its JWT, and no email or password.
- The existing Row Level Security policies (`user_id = auth.uid()`) therefore confine the visitor to their own rows, exactly as for a real user. There is no shared demo account and no service-role access in the demo path.
- The sample data is written **with the visitor's own session**, so RLS applies even to seeding.
- Starting the demo while signed in to a real account signs that account out first. Signing up from the demo drops the anonymous session.
- Demo sessions can't add a phone number or send texts. AI use is capped per demo session (40 chat messages, 15 plan generations), in addition to the normal per-minute chat limit. Supabase rate-limits anonymous sign-ins per IP (30/hour by default).
- **Reset** deletes that visitor's rows and re-seeds them. It only works for anonymous sessions.

**Sample data** (`src/lib/demo/sample-data.ts`):
- Goals: Exercise 4×/week, Finish college coursework 5 h/week, Build my business 30 min/day, and a $1,000 emergency fund.
- A 9–5 schedule, an evening class and a commute.
- Two weeks of history with a realistic pattern (evening study sessions slip).
- Today's plan, where anything whose time has passed is already checked off.
- A check-in from yesterday and two remembered preferences.

All dates are relative to the visitor's own timezone.

**Housekeeping:** anonymous demo users aren't deleted automatically. To purge ones older than 7 days (their data cascades), run this in the SQL editor:

```sql
delete from auth.users where is_anonymous and created_at < now() - interval '7 days';
```

## Local SMS demo with ngrok

Twilio can't reach `localhost`, so expose your local app through a temporary HTTPS tunnel.

1. Fill in `.env.local`:
   - `SMS_MODE=live`
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `OPENAI_API_KEY`
2. Start the app: `npm run build && npm start` (or `npm run dev`). It serves on port 3000.
3. In a second terminal: `ngrok http 3000`. Copy the `https://….ngrok-free.app` forwarding URL.
4. Add `TWILIO_WEBHOOK_BASE_URL=https://<id>.ngrok-free.app` to `.env.local` and restart the app. The browser can stay on `http://localhost:3000`.
5. In the Twilio Console, open **Phone Numbers → Manage → Active numbers → (your number) → Messaging configuration**. Under "A message comes in", choose **Webhook**, enter `https://<id>.ngrok-free.app/api/sms/inbound`, set the method to **HTTP POST**, and click Save.
6. In the app, go to **Settings → Text message check-ins**. Enter **your** mobile number, check the consent box and save; you'll receive the confirmation text.
7. Text your Twilio number: "What should I focus on tonight?" The assistant replies within a few seconds, using your goals and schedule.
8. For the accountability exchange:
   - Add a task with a time (e.g. "Workout" at 7:00 PM).
   - Tap **Settings → Send a check-in now**. You'll get "You planned "Workout" at 7:00 PM. Still happening?"
   - Reply "Can't tonight, work ran late." The assistant acknowledges it and proposes a new time.
9. Every text also appears in the app under **Assistant → History → Text messages**.

**Rehearse without a phone:** `node scripts/simulate-inbound-sms.mjs "+1YOURNUMBER" "What should I focus on tonight?"` sends a correctly signed fake webhook to `http://localhost:3000/api/sms/inbound`. With `SMS_MODE=live`, the AI reply goes to your real phone.

**Trial accounts:** a Twilio trial can only text **verified** numbers (Twilio Console → Phone Numbers → Verified Caller IDs), and it prefixes messages with "Sent from your Twilio trial account".

**Troubleshooting:** the server log explains every rejected or ignored text:
- `[sms] webhook rejected: invalid X-Twilio-Signature` means `TWILIO_WEBHOOK_BASE_URL` doesn't exactly match the URL you configured in Twilio.
- `[sms] inbound text from a number that isn't linked…` means the phone number isn't saved with SMS consent on an account.
- `[ai] … failed` shows OpenAI status and error codes (never keys).

## SMS architecture (Twilio)

```
Outbound: Vercel Cron → /api/cron/dispatch → dueNotifications() (pure, per-user timezone,
          quiet hours, dedupe keys) → deliverNotification() → SmsProvider (Twilio | Test)

Inbound:  SMS → Twilio → POST /api/sms/inbound → verify X-Twilio-Signature → log (dedupe by MessageSid)
          → identify user by phone → STOP/START/HELP handling → save as check-in if it answers a
          recent check-in → store in the user's SMS conversation → build context → AI reply
          → deliverNotification() → Twilio
```

- `src/lib/notifications/providers/`: the `SmsProvider` interface, the Twilio REST provider (no SDK) and the test provider.
- `src/lib/notifications/service.ts`: the **only** way to send a message. It enforces phone number + consent + no opt-out, and records every attempt.
- `src/lib/notifications/scheduler.ts`: morning check-in, reminders before timed priority tasks ("You planned to work out at 6:30. Still happening?"), and the evening check-in, all in the user's own timezone.
- `src/lib/notifications/inbound.ts`: the two-way pipeline. It replies after the webhook has returned, because Twilio times out at 15 seconds. If several accounts list the same number, it uses the one with the most recent SMS consent.
- Proactive texts (check-ins and reminders) are also added to the user's SMS conversation, so the AI knows what a reply like "can't tonight" refers to.
- Signature verification accepts the configured public URL (`TWILIO_WEBHOOK_BASE_URL`, falling back to `NEXT_PUBLIC_APP_URL`) or the URL reconstructed from forwarding headers. Either way, the HMAC must match `TWILIO_AUTH_TOKEN`.
- `src/app/api/sms/status`: the delivery-status callback, which marks failed or undelivered messages.

<a id="twilio-setup"></a>**Twilio setup (production):**

1. Buy a number and create a Messaging Service in Twilio. For US numbers, complete A2P 10DLC registration.
2. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` (or `TWILIO_MESSAGING_SERVICE_SID`), `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL=https://<your-domain>` and `SMS_MODE=live`.
3. In the Messaging Service (or phone number) settings, set **"A message comes in"** to `POST https://<your-domain>/api/sms/inbound`.
4. Keep Twilio's default opt-out handling on. It sends the carrier-required STOP/HELP replies, and the app mirrors opt-outs in its own database.
5. Add phone number verification (e.g. Twilio Verify, which will set `profiles.phone_verified_at`) before sending at scale.

## Intentionally not implemented yet

- **Production phone verification.** The verification foundation, enforcement switch and development test mode exist. Sending real verification codes needs a Twilio Verify provider (see above).
- **Automatic memory extraction.** "Things to remember" are entered by the user. The `user_memories.source = 'assistant'` value is reserved for this.
- Calendar, finance or fitness integrations, voice, billing and native apps: the architecture leaves room for them (provider interfaces, structured context, a channel column on conversations and messages), but there are no placeholder buttons.
- Multi-day or future-date planning. Planning covers the rest of today.

## Project structure

```
src/
  app/                 routes (landing, (auth), onboarding, (app)/…, api/…)
  components/          UI primitives + feature components
  config/brand.ts      product name, tagline, copy
  lib/
    ai/                context builder/renderer, prompts, chat, planner, insight, review, memory
    actions/           server actions (all validate input with zod and check the session)
    data/              typed queries (always scoped by user_id, and RLS applies too)
    notifications/     SMS providers, scheduler, service, inbound pipeline, signature check
    planning/          free-window computation, plan validation, rule-based planner
    progress/          goal progress + pace
    review/            weekly statistics
    supabase/          server / browser / admin / proxy clients
supabase/migrations/   schema + RLS
supabase/tests/        local RLS verification
```

## Rebranding

- Name, tagline and copy: `src/config/brand.ts`
- Colors: CSS tokens at the top of `src/app/globals.css` (`--accent` etc., light and dark); per-user themes are the `[data-theme]` blocks below them
- Default assistant name (for users who haven't chosen one): `brand.assistantName`
- Logo mark: `src/components/logo.tsx` and `src/app/icon.svg`
- Consent text: `src/lib/notifications/consent.ts` (it uses the brand name)
