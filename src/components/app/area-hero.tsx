import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * The landing page's forest hero, brought into the app: each area opens on a
 * forest band with the landing mountain behind it, a gold italic title and the
 * area's own live numbers. Inside, components render with the night palette.
 */
export function AreaHero({
  eyebrow,
  title,
  line,
  actions,
  aside,
  children,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  line?: ReactNode;
  actions?: ReactNode;
  aside?: ReactNode;
  /** A row of figures under the title (see HeroStats). */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section data-mode="dark" className={cn("area-hero hero-forest relative isolate overflow-hidden rounded-[22px] px-6 py-8 sm:px-10 sm:py-10", className)}>
      <div aria-hidden className="area-hero-art" />
      <div aria-hidden className="area-hero-glow" />
      <div className={cn("relative grid items-center gap-8", aside ? "lg:grid-cols-[1.25fr_1fr]" : null)}>
        <div className="stagger">
          {eyebrow ? <p className="type-eyebrow">{eyebrow}</p> : null}
          <h1 className="type-display mt-3 text-[40px] leading-[1.02] tracking-[-0.01em] sm:text-[56px]">{title}</h1>
          {line ? <p className="hero-muted mt-3 max-w-[46ch] text-[16px] leading-relaxed sm:text-[17px]">{line}</p> : null}
          {actions ? <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div> : null}
        </div>
        {aside ? <div className="stagger relative flex justify-center lg:justify-end">{aside}</div> : null}
      </div>
      {children ? <div className="relative mt-8 border-t border-[rgba(236,230,214,0.12)] pt-6">{children}</div> : null}
    </section>
  );
}
