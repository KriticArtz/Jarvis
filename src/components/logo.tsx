import Link from "next/link";
import { brand } from "@/config/brand";
import { cn } from "@/lib/cn";

/*
 * The Arovenna emblem: a serif A whose crossbar is a rising, crescent-shaped
 * sweep with a mountain peak standing on it. A clean vector tracing of the
 * approved emblem (see the brand reference), drawn in currentColor on a
 * 100×100 grid. The mountain's facet is a cut-out, so it reads on any ground.
 */
export const EMBLEM_PATHS = [
  // The A: hairline left stroke, heavy right stroke, pointed apex.
  "M48.2 5H52.4L89 88H76.4L50.4 22.5L19.6 88H12.6Z",
  // Foot serifs.
  "M5.5 91.5H26.5L24.6 87.6H9.2ZM69.5 91.5H95L92.6 87.6H72.2Z",
  // The crescent sweep (the crossbar).
  "M15.2 86.5C22 70 40.5 58 67 55.4L71.4 65.8C53.5 60.4 34.5 66.8 23.2 88Z",
  // The mountain, with its lit facet cut out.
  "M39.4 62.7L47.4 52L50 54.6L54.6 43.6L64.2 57.5C55 57.8 47 59.6 39.4 62.7ZM54.6 47.6L52 56L54.8 53.4L58.2 57.1Z",
] as const;

/**
 * The mark the public landing page has always shown: two slanted bars over an
 * open triangle. The landing is outside the redesign, so inside its .landing
 * wrapper this is drawn instead of the emblem (see globals.css).
 */
const LANDING_SYMBOL =
  "M27.86 11.61L45.18 11.61L10.89 68.75L2.2 54.32ZM72.14 11.61L54.82 11.61L89.11 68.75L97.8 54.32ZM50 27.68L80.86 79.11L75.36 88.39L24.64 88.39L19.14 79.11ZM50 52.68L64.89 77.5L35.11 77.5Z";

/** The bare emblem, in currentColor. */
export function ArovennaSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false" fill="currentColor">
      <g className="emblem-app">
        {EMBLEM_PATHS.map((d) => (
          <path key={d} d={d} fillRule="evenodd" />
        ))}
      </g>
      <g className="emblem-landing">
        <path d={LANDING_SYMBOL} fillRule="evenodd" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** The app mark: the emblem in champagne gold on a forest-green tile. Works on light and dark grounds. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("brand-mark size-8", className)} aria-hidden="true">
      <ArovennaSymbol className="brand-mark-symbol" />
    </span>
  );
}

/*
 * AROVENNA, traced from the supplied wordmark (the A drawn without a crossbar,
 * thick and thin strokes). In currentColor; size it by height.
 */
const WORDMARK =
  "M241,856 L248,856 L209,930 L203,930 Z M241,856 L248,856 L286,930 L274,930 Z M335,856 L346,856 L346,930 L335,930 Z M346,856 L362,856 C380,856 386,866 386,876 C386,887 379,896 362,896 L346,896 L346,891 L360,891 C371,891 375,884 375,876 C375,867 370,861 360,861 L346,861 Z M357,896 L368,896 L389,930 L377,930 Z M473,855.5 A40,37.5 0 1 0 473.01,855.5 Z M473,860.5 A29,32.5 0 1 1 472.99,860.5 Z M550,856 L562,856 L590,930 L582,930 Z M614,856 L620,856 L590,930 L583,930 Z M666,856 L677,856 L677,930 L666,930 Z M677,856 L713,856 L713,861 L677,861 Z M677,889 L703,889 L703,894 L677,894 Z M677,925 L714,925 L714,930 L677,930 Z M764,856 L770,856 L770,930 L764,930 Z M818,856 L824,856 L824,930 L818,930 Z M764,856 L776,856 L824,930 L812,930 Z M878,856 L884,856 L884,930 L878,930 Z M932,856 L938,856 L938,930 L932,930 Z M878,856 L890,856 L938,930 L926,930 Z M1010,856 L1017,856 L983,930 L977,930 Z M1010,856 L1017,856 L1051,930 L1038,930 Z";

export function Wordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="196 850 862 86" className={cn("h-3 w-auto", className)} role="img" aria-label={brand.name}>
      <path d={WORDMARK} fill="currentColor" />
    </svg>
  );
}

/** Small mark and an understated wordmark. */
export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} aria-label={`${brand.name} home`} className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="size-7" />
      <Wordmark className="h-[11px]" />
    </Link>
  );
}
