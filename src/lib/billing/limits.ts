/**
 * Pure limit decisions (unit-tested). The server gathers the numbers
 * (src/lib/billing/gate.ts); these functions only decide.
 */
import { PLAN_LIMITS, type Tier } from "./plans";

/**
 * advisor     a message to the advisor (app, text or email reply)
 * planning    AI daily plan, daily insight, weekly review
 * onboarding  AI draft of the first plan in The Ascent
 * background  housekeeping such as conversation summaries (cost caps only)
 */
export type AIUse = "advisor" | "planning" | "onboarding" | "background";

export interface AIUsageNumbers {
  advisorToday: number;
  advisorMonth: number;
  onboardingDrafts: number;
  /** This person's estimated AI spend this month (USD). */
  costMonth: number;
  /** Everyone's estimated AI spend this month (USD). */
  globalCostMonth: number;
  globalBudgetUsd: number;
}

export type BlockReason = "upgrade" | "daily_limit" | "monthly_limit" | "bank_limit" | "cost_cap" | "budget";
export type Decision = { ok: true } | { ok: false; reason: BlockReason; message: string };

/** Reasons where the person should see an upgrade offer (Free only). */
export function offersUpgrade(tier: Tier, reason: BlockReason): boolean {
  return tier === "free" && (reason === "upgrade" || reason === "daily_limit" || reason === "monthly_limit");
}

export function decideAI(tier: Tier, use: AIUse, n: AIUsageNumbers): Decision {
  const L = PLAN_LIMITS[tier];
  if (n.globalBudgetUsd >= 0 && n.globalCostMonth >= n.globalBudgetUsd) {
    return { ok: false, reason: "budget", message: "The advisor is taking a short break. Your plan, tasks and templates all still work." };
  }
  if (n.costMonth >= L.aiCostCapUsd) {
    return { ok: false, reason: "cost_cap", message: "You've reached this month's advisor limit. It resets on the 1st; your plan and templates still work." };
  }
  if (use === "planning" && !L.aiPlanning) {
    return { ok: false, reason: "upgrade", message: "AI planning is part of Pro. Your plan was made with the built-in templates." };
  }
  if (use === "onboarding" && n.onboardingDrafts >= L.onboardingAIDrafts) {
    return { ok: false, reason: "upgrade", message: "More AI drafts are part of Pro. This one uses the built-in templates." };
  }
  if (use === "advisor") {
    if (n.advisorToday >= L.advisorPerDay) {
      return {
        ok: false,
        reason: "daily_limit",
        message:
          tier === "free"
            ? `You've used today's ${L.advisorPerDay} free advisor messages. They refresh at midnight, or upgrade to Pro for up to ${PLAN_LIMITS.pro.advisorPerDay} a day.`
            : `You've reached today's ${L.advisorPerDay} advisor messages. They refresh at midnight.`,
      };
    }
    if (n.advisorMonth >= L.advisorPerMonth) {
      return {
        ok: false,
        reason: "monthly_limit",
        message: tier === "free" ? "You've used this month's free advisor messages. Upgrade to Pro for up to 50 a day." : "You've reached this month's advisor messages. They reset on the 1st.",
      };
    }
  }
  return { ok: true };
}

export interface TextUsageNumbers {
  textsMonth: number;
  globalTextsMonth: number;
  globalBudgetTexts: number;
}

export function decideText(tier: Tier, n: TextUsageNumbers): Decision {
  const L = PLAN_LIMITS[tier];
  if (L.textsPerMonth <= 0) return { ok: false, reason: "upgrade", message: "Text check-ins are part of Pro." };
  if (n.globalTextsMonth >= n.globalBudgetTexts) return { ok: false, reason: "budget", message: "Texts are paused for the rest of the month." };
  if (n.textsMonth >= L.textsPerMonth) return { ok: false, reason: "monthly_limit", message: `You've used this month's ${L.textsPerMonth} texts. Keep talking in the app; texts reset on the 1st.` };
  return { ok: true };
}

export function decideEmail(tier: Tier): Decision {
  return PLAN_LIMITS[tier].emailCheckIns ? { ok: true } : { ok: false, reason: "upgrade", message: "Email check-ins are part of Pro." };
}

/** Check-ins the advisor starts (push or email), per local day. */
export function decideCheckIn(tier: Tier, sentToday: number): Decision {
  const max = PLAN_LIMITS[tier].checkInsPerDay;
  if (max <= 0) return { ok: false, reason: "upgrade", message: "Check-ins aren't available here." };
  if (sentToday >= max) return { ok: false, reason: "daily_limit", message: `That's today's ${max} check-ins.` };
  return { ok: true };
}

export function decideBank(tier: Tier, linked: number): Decision {
  const max = PLAN_LIMITS[tier].banks;
  if (max <= 0) return { ok: false, reason: "upgrade", message: "Linking a bank is part of Pro. Manual accounts and spending stay free." };
  if (linked >= max) return { ok: false, reason: "bank_limit", message: `Pro links up to ${max} banks. Remove one to link another.` };
  return { ok: true };
}
