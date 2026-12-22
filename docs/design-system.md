# Arovenna design system

The redesign ("Your Life. In Alignment.") follows the Personal Operating System concept. This is the map of where each part lives.

## Foundations
- **Tokens:** `src/app/globals.css`. Light is warm ivory with forest-green actions and champagne-gold accents; dark is deep forest with champagne-gold actions, warm cream text and sage secondary text. The two are designed separately, not inverted. Other saved themes (Ocean, Midnight, ...) still work.
- **Type:** Cormorant Garamond for display and editorial moments (`.type-display`), Geist for UI and data, Geist Mono for clock numerals.
- **Emblem:** `src/components/logo.tsx` (`EMBLEM_PATHS`): a vector tracing of the approved A-mountain emblem with its crescent sweep. Favicons, the Apple touch icon and the social image are rendered from the same paths.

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
`src/lib/ui/navigation.ts`: Today, Goals, Plan, Advisor, Health, Finances, Progress (+ Settings). Phones show four tabs and a More sheet.
