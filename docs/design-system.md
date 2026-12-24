# Arovenna design system

The redesign ("Your Life. In Alignment.") follows the Personal Operating System concept. This is the map of where each part lives.

## Foundations
- **Tokens:** `src/app/globals.css`. Light is warm ivory with forest-green actions and champagne-gold accents; dark is deep forest with champagne-gold actions, warm cream text and sage secondary text. The two are designed separately, not inverted. Other saved themes (Ocean, Midnight, ...) still work.
- **Type:** Cormorant Garamond for display and editorial moments (`.type-display`), Geist for UI and data, Geist Mono for clock numerals.
- **Emblem:** `src/components/logo.tsx` (`EMBLEM_PATHS`): a vector tracing of the approved emblem (updated Dec 22): a serif A framing two mountain peaks and a sweeping path, under a fine open gold ring. The app's favicons (`src/app/(app)`, `(auth)`, `onboarding`), the install icons (`public/app/`) and the phone app icons (`mobile/assets/`) are rendered from the same paths.
- **The public landing page is outside the redesign.** It keeps its original palette, display face, mark, tagline, favicon and link preview, pinned by the landing block at the end of `globals.css`, `brand.tagline` and the root icon files. Change the app palette freely; never those. Check with a screenshot diff of `/` against production.

## Brand components (`src/components/brand/`)
- `mountain.tsx`: the mountain scene (theme-aware) and `MoonRing`.
- `climb.tsx`: the climb panel, stage track and streak chip.
- `icons.tsx`: the navigation icon family (outline, filled when active).
- `charts.tsx`: bar chart and stat, with screen-reader tables.

## The climb
`src/lib/progress/climb.ts`. Only real activity moves the mountain: a day counts when a task was completed or progress was logged on it. Stages by active days in the last 28: Basecamp (0–3), Building Momentum (4–10), The Ascent (11–19), The Summit (20+). Onboarding never moves it.

## Motion
Mountain illumination, ring and bar draw-in, step transitions in The Ascent, the first-win check. Everything is inside `prefers-reduced-motion: no-preference`.

## Navigation
`src/lib/ui/navigation.ts`: Today, Goals, Plan, Advisor, Health, Finances, Progress (+ Alerts and Settings). Phones show four tabs and a More sheet, with Alerts also in the header.

## Honest states
- Integrations: `src/lib/integrations/catalog.ts` lists every planned integration with its availability (Connect account, Setup required, Coming soon, Through another app). `components/brand/integration-list.tsx` shows "Connected" or "Needs attention" only when the caller passes a real connection row.
- Health numbers carry their source ("Synced" or "Logged by you"); synced wins for a day, nothing is estimated (`src/lib/health/entries.ts`).
- Plan & billing says Free, with paid plans Coming soon; there is no checkout.

## Desktop
The content column is 760 px on tablets, 1080 px from `lg` and 1240 px from `2xl`. A page can ask for more (`data-layout="wide"`, 1360 px) or less (`data-layout="narrow"`, 880 px, the Advisor chat). Settings gets a sticky section menu from `lg`.
