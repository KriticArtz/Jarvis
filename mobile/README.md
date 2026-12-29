# Arovenna mobile (iOS + Android)

The Arovenna app for phones: a **native shell around the same redesigned app
as the desktop**, so every feature ships once for every platform. The native
layer does what a browser can't:

- **Sign-in** with the user's Arovenna account, branded and native. The
  session lives in the iOS Keychain / Android Keystore (`expo-secure-store`).
- **The app itself** (Today, Goals, Plan, Advisor, Health, Finances, Progress,
  Notifications, Settings) in a full-screen web view, signed in through a
  one-time web session (see "Signing in the web view").
- **Health sync**: reads **Apple Health** (HealthKit, iOS) or **Health
  Connect** (Android) with the user's permission and syncs daily totals and
  workout summaries to the backend. Opened natively from Health → "Health sync
  on this phone", which only appears inside the app.
- **Native tab bar**: the same tabs as the web app's phone bar (which the web
  app hides inside the app), drawn natively; the web app tells it which tabs
  the person kept (`src/ui/TabBar.tsx`, bridge in `src/shell/bridge.ts`).
- **Push notifications**: reminders, today's next step and check-ins
  (`src/push`, server side in `docs/push-notifications.md`).
- **Face ID / biometric lock**, off by default, with the passcode as
  fallback and a privacy cover in the app switcher (`src/lock`).
- **Share sheet** for progress (web `ShareButton` → native `Share`).
- **Offline screen** that recovers by itself when the connection returns.
- **Apple Calendar (iPhone)**: reads events read-only with EventKit (past 7
  days, next 30) and syncs them to `/api/integrations/apple-calendar/*` on
  open and foreground, at most every 30 minutes (`src/calendar`). Android
  users connect Google Calendar on the web instead.
- **This phone** (native settings: notifications, app lock, Apple Calendar, health sync),
  opened from Settings in the app.
- **Pro subscriptions** through Apple / Google billing via RevenueCat, when
  `/upgrade` or `/billing` asks (`src/purchases.ts`).
- Android back button, pull to refresh, and links to other sites open in the
  system browser.

## Store identifiers

iOS bundle id and Android package: **`com.arovenna.app`** (permanent once
published). URL scheme `arovenna`. Version 1.0.0; build numbers are managed by
EAS (`eas.json`, `autoIncrement`).

## Bridge (web ↔ native)

The page posts JSON with `window.ReactNativeWebView.postMessage`; the app
answers by dispatching an `arovenna:native` event. Only messages from the
Arovenna origin are accepted, and every one is validated
(`src/shell/bridge.ts`, tested). Web side: `src/lib/shell.ts`.

| From the page | What the app does |
|---|---|
| `nav` `{tabs, more}` | draws the tab bar |
| `share` `{text, url?, title?}` | opens the share sheet |
| `push:get` / `push:enable` / `push:disable` / `push:test` | answers `push:status` |
| `arovenna:subscribe` `{interval}` / `arovenna:manage-subscription` | store purchase / store settings |

From the app: `navigate` `{href}` (tab taps, tapped notifications) and
`push:status` `{state, message?}`.

## Screens

| Screen | File | States |
|---|---|---|
| Sign in | `src/screens/SignInScreen.tsx` | idle, signing in, wrong password, offline; links to sign-up and password reset on the web |
| App | `src/screens/AppScreen.tsx` | branded loading, loaded, offline (recovers by itself), server error with retry |
| This phone | `src/screens/PhoneSettingsScreen.tsx` | notifications on / off / blocked / not available, app lock, health sync |
| Lock | `src/screens/LockScreen.tsx` | locked (asks straight away), failed, sign out |
| Health sync | `src/screens/HealthScreen.tsx` | loading, not supported, not connected, syncing, connected, needs attention, status unavailable |

Colours and the emblem match the web app (`src/ui/theme.ts`, `src/ui/brand.tsx`).

## Signing in the web view

The native refresh token is never handed to the web view (both sides rotating
one refresh token would sign the user out). Instead:

```
native session ──POST /api/native/web-session (Bearer access token, { next })──▶ server
server: verify token → admin.generateLink(magiclink) → { path: "/auth/callback?token_hash=…&type=magiclink&next=/dashboard" }
web view loads that path → /auth/callback verifies it once → its own web session → /dashboard
```

No email is sent; the token is one-time and short-lived. If the web session
later ends (`/login`), the shell hands over again (up to 3 times). Logging out
in the app lands on `/`, which signs the phone out too. Routing rules are pure
and tested: `src/shell/routes.ts`.

## What it reads (read-only)

| Arovenna field | Apple Health (HealthKit) | Health Connect |
|---|---|---|
| Steps | `HKQuantityTypeIdentifierStepCount` (daily sum) | `Steps` (daily aggregate) |
| Active energy | `HKQuantityTypeIdentifierActiveEnergyBurned` | `ActiveCaloriesBurned` |
| Distance | `HKQuantityTypeIdentifierDistanceWalkingRunning` | `Distance` |
| Sleep | `HKCategoryTypeIdentifierSleepAnalysis` (asleep stages only) | `SleepSession` (asleep stages, or the whole session) |
| Workouts | `HKWorkoutTypeIdentifier` | `ExerciseSession` (+ energy/distance aggregated within it) |

Nothing else is requested: no heart rate, locations/routes, clinical records,
or write access. iOS: `NSHealthUpdateUsageDescription` is disabled (read
only). Android: exactly five `android.permission.health.READ_*` permissions.

## How it works

```
App opens / returns to foreground (≥30 min since last sync)
  → read the last 7 days (30 on first connect) from HealthKit / Health Connect
  → normalize (src/health/normalize.ts): local dates, merged sleep, workout
    type mapping, rounding, server limits
  → POST /api/integrations/fitness/sync   (Authorization: Bearer <Supabase access token>)
```

- **Auth:** Supabase email/password sign-in, the same account as the web app.
  The session is kept in the iOS Keychain / Android Keystore
  (`expo-secure-store`). The backend takes the user id ONLY from the verified
  access token; payloads contain no user id.
- **Endpoints used** (already in the web app): `connect`, `sync`,
  `disconnect`, and `status` (GET status / POST a problem report) under
  `/api/integrations/fitness/`.
- **Idempotent:** days are keyed by date and workouts by the platform's id, so
  re-sending a week is safe.
- **Health data is never stored by this app** — it goes from the platform
  store straight to the API, and is never logged.
- **Status on the web:** Settings → Integrations → Health & Fitness shows
  Not connected / Syncing / Connected / Needs attention.

## Setup

```bash
cd mobile
cp .env.example .env          # public values only — see the file
npm install
npx expo install --fix        # align native module versions (incl. react-native-webview, react-native-svg) with the Expo SDK
npx expo prebuild             # generates ios/ and android/ (gitignored)
npx expo run:ios              # needs macOS + Xcode, and a real iPhone for Health data
npx expo run:android          # needs Android Studio; Health Connect on Android 8+
```

HealthKit and Health Connect do **not** work in Expo Go; use a development
build (`expo-dev-client`, included) or EAS Build.

Checks that run in the web repo: `normalize.test.ts` (validated against the
server's real sync schema) runs with the root `npm test`. Inside `mobile/`,
`npm run typecheck` type-checks the app against the installed libraries.

## Not done yet (TODO)

- **Background sync:** syncs on app open/foreground only. Next: HealthKit
  background delivery (`enableBackgroundDelivery` + the plugin's
  `background: true`) and an Android WorkManager job with the
  `READ_HEALTH_DATA_IN_BACKGROUND` permission.
- **Incremental sync:** re-reads a 7-day window each time; could use HealthKit
  anchors / Health Connect change tokens.
- **Sign in with Google/Apple** in the app (email/password only for now).
- **Store listing** (screenshots, description, privacy answers).
- **Universal links** (needs the Apple Team ID for apple-app-site-association).
- **iOS can't report "permission off":** HealthKit hides whether read access
  was denied (denied types just return nothing). Android reports it
  (`permission_denied` → "Needs attention" on the web).
