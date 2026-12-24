# Platforms: desktop, Windows, iOS and Android

Arovenna is one product with one codebase, one account system and one
database. Each platform gets an interface suited to it, not a separate app.

| Platform | What runs | Where |
|---|---|---|
| Desktop browsers (Windows first) | The Next.js app with the desktop layout: navigation rail, wide multi-column pages, section menu in Settings | `src/app/(app)` |
| Installed desktop window (Windows, macOS) | The same app installed from Edge or Chrome ("Install Arovenna"), in its own window with its own icon | `public/app/manifest.webmanifest` |
| Phones and tablets, browser | The same app with the phone layout: tab bar, More sheet, safe areas | `src/app/(app)` |
| iOS and Android app | A native shell (sign-in, health sync) around the same app | `mobile/` |

## Windows today

Arovenna is installable on Windows now, with no separate build: in Edge or
Chrome, open the app and choose **Install Arovenna** (or *Apps → Install this
site as an app*). It opens in its own window, appears in the Start menu and
taskbar, and supports the window-controls overlay. The manifest is only linked
from the app's own pages (sign-in, onboarding, the signed-in app), never the
public landing page.

## A packaged Windows app later (Tauri or Electron)

The app is ready to be wrapped without a rewrite:

- **What the wrapper loads:** the deployed app's `/dashboard` (the manifest's
  `start_url`), exactly like the phone shell. No second front end.
- **Sign-in:** the user signs in on the page itself (cookie session), or, if
  the wrapper adds a native sign-in, it can reuse the phone app's hand-off:
  `POST /api/native/web-session` with the Supabase access token returns a
  one-time `/auth/callback` path for the window (see `mobile/README.md`).
- **Native extras a wrapper would add:** system notifications (reminders are
  already stored in `public.reminders`; push delivery is marked Coming soon),
  start on login, a tray icon, deep links (`arovenna://…`), auto-update.
- **Recommended:** Tauri 2 (small, uses WebView2 on Windows). Load the remote
  URL, allow-list only the app's origin, open other links in the default
  browser (same rule as `mobile/src/shell/routes.ts`), and sign with an EV
  certificate for SmartScreen.

## What is not built yet

These have their full screens and honest states in the app, and need backend
or third-party work to become live:

| Feature | In the app now | To finish |
|---|---|---|
| Outlook and Apple calendars | Listed as Coming soon in Plan → Calendar and Settings | Microsoft Graph OAuth; EventKit in the phone app |
| Fitbit, Garmin, Oura | Listed as Coming soon in Health | Each vendor's OAuth API and a sync job into `fitness_daily_summaries` |
| Samsung Health | Shown as arriving through Health Connect | Nothing: it works through Health Connect on Android |
| Push notifications | Channel listed as Coming soon; reminders work in the app | Web Push (VAPID) and APNs/FCM in the phone app, plus a scheduler for `public.reminders` |
| Reminder delivery by text or email | Reminders show on Today and Notifications | Extend the check-in scheduler to send due reminders |
| Paid plans | Plan & billing says Free, paid plans Coming soon | Pricing decisions, a checkout (Stripe or store billing), and the subscription policy update |
| Bank connections, Google Calendar, AI, texts, email | Built; each shows Setup required when the server lacks its keys | Set the keys in the deployment (PLAID_*, GOOGLE_*, OPENAI_*, TWILIO_*, RESEND_*) |
