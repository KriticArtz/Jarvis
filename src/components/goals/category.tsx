import { BookOpen, Briefcase, Dumbbell, GraduationCap, HeartPulse, Landmark, Rocket, Sparkles, Sprout, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** A glyph per goal category (free text; unknown categories get the growth sprout). */
const ICONS: Record<string, LucideIcon> = {
  fitness: Dumbbell,
  health: HeartPulse,
  school: GraduationCap,
  career: Briefcase,
  business: Rocket,
  money: Landmark,
  finance: Landmark,
  finances: Landmark,
  reading: BookOpen,
  relationships: Users,
  personal: Sparkles,
  discipline: Sparkles,
  growth: Sprout,
};

export function categoryIcon(category: string): LucideIcon {
  return ICONS[category.trim().toLowerCase()] ?? Sprout;
}

/** The goal's category as a gold-lit tile, the concept's goal-card thumbnail. */
export function CategoryTile({ category, className }: { category: string; className?: string }) {
  const Icon = categoryIcon(category);
  return (
    <span className={cn("category-tile flex size-12 shrink-0 items-center justify-center rounded-[14px] text-gold-ink", className)} aria-hidden>
      <Icon className="size-[22px]" strokeWidth={1.6} />
    </span>
  );
}
