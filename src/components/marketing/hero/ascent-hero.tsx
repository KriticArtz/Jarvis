import type { CSSProperties } from "react";
import Link from "next/link";
import { getImageProps } from "next/image";
import { Cormorant_Garamond } from "next/font/google";
import { ArrowRight } from "lucide-react";
import { brand } from "@/config/brand";
import { cn } from "@/lib/cn";
import { BEGIN_HREF } from "./nav-links";
import styles from "./hero.module.css";

/** The editorial serif for the hero headline (same face and options as the app's display serif). */
const serif = Cormorant_Garamond({ variable: "--font-serif", weight: ["500", "600"], style: ["normal", "italic"], subsets: ["latin"] });

/** Where "Explore Arovenna" leads: the live demo account, no sign-up needed. */
export const EXPLORE_HREF = "/demo";

/**
 * The landscape, art-directed: a wide frame with the summit to the right of
 * the words on landscape screens, a tall frame with the summit centred above
 * them on phones. Decorative, so it has no alt text. Served through the
 * image optimizer (AVIF/WebP at the right width; quality 85 keeps the night
 * sky free of banding, allowed in next.config.ts) and fetched with high
 * priority, since it fills the first screen.
 */
function Landscape() {
  const common = { alt: "", quality: 85 };
  const {
    props: { srcSet: wide },
  } = getImageProps({ ...common, src: "/landing/hero-desktop.jpg", width: 3200, height: 1800, sizes: "100vw" });
  const {
    props: { srcSet: tall, ...img },
  } = getImageProps({ ...common, src: "/landing/hero-mobile.jpg", width: 1200, height: 2400, sizes: "100vw" });
  return (
    <div className={styles.art} aria-hidden="true">
      <picture>
        <source media="(orientation: landscape) and (min-width: 768px)" srcSet={wide} sizes="100vw" />
        <img {...img} srcSet={tall} sizes="100vw" alt="" fetchPriority="high" decoding="async" className={styles.artImg} />
      </picture>
    </div>
  );
}

/**
 * Landing hero: a moonlit alpine summit, the brand line and the two ways in.
 * The mountain stands for the climb, the moon for what you reach toward.
 */
export function AscentHero() {
  return (
    <section className={cn(styles.hero, serif.variable)} aria-labelledby="hero-title">
      <Landscape />
      <div className={styles.scrim} aria-hidden="true" />
      <div className={styles.content}>
        <div className={styles.copy}>
          <p className={cn(styles.eyebrow, styles.rise)}>The Personal Operating System</p>
          <h1 id="hero-title" className={cn(styles.title, styles.rise)} style={{ "--i": 1 } as CSSProperties}>
            Your life. <span className={styles.titleSecond}>In alignment.</span>
          </h1>
          <p className={cn(styles.lede, styles.rise)} style={{ "--i": 2 } as CSSProperties}>
            Reach for more. Move with purpose.
          </p>
          <p className={cn(styles.body, styles.rise)} style={{ "--i": 3 } as CSSProperties}>
            {brand.name} brings your goals, routines, health, and finances into one clear picture, helping you turn intention into consistent action.
          </p>
          <div className={cn(styles.actions, styles.rise)} style={{ "--i": 4 } as CSSProperties}>
            <Link href={BEGIN_HREF} className={cn(styles.cta, styles.heroCta)}>
              Begin Your Ascent <ArrowRight className={cn("size-4", styles.ctaArrow)} aria-hidden />
            </Link>
            <Link href={EXPLORE_HREF} className={cn(styles.ctaQuiet, styles.heroCta)}>
              Explore {brand.name}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
