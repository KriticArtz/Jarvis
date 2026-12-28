"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { saveGuestAccount, type AuthState } from "@/app/(auth)/actions";
import { Field, FormMessage, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { brand } from "@/config/brand";

/**
 * "Save your climb": a guest adds an email and password, and the plan they
 * just made becomes their account. Shown at the summit and from the guest
 * banner.
 */
export function SaveClimb({ compact = false }: { compact?: boolean }) {
  const [state, action] = useActionState<AuthState, FormData>(saveGuestAccount, {});
  if (state.message === "saved") {
    return (
      <div className="flex items-start gap-3 rounded-tile border border-gold/50 bg-surface p-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gold text-accent-foreground">
          <Check className="size-4" strokeWidth={3} aria-hidden />
        </span>
        <div className="text-[14px] leading-snug">
          <p className="font-semibold">Your climb is saved.</p>
          <p className="mt-0.5 text-muted">Log in with {state.email} on any device.</p>
        </div>
      </div>
    );
  }
  if (state.message) {
    return <FormMessage tone="success">{state.message}</FormMessage>;
  }
  return (
    <form action={action} className="flex flex-col gap-3 rounded-tile border border-gold/50 bg-surface p-4 shadow-card" noValidate>
      {compact ? null : (
        <div>
          <p className="text-[15px] font-semibold">Save your climb</p>
          <p className="mt-0.5 text-[13px] text-muted">Your goal and plan become your account, so you can open them on any device.</p>
        </div>
      )}
      <Field label="Email" htmlFor="save-email">
        <Input id="save-email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.email} />
      </Field>
      <Field label="Password" htmlFor="save-password" hint="At least 8 characters.">
        <Input id="save-password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <FormMessage>{state.error}</FormMessage>
      <SubmitButton variant="gold" pendingText="Saving…">Save my account</SubmitButton>
      <p className="text-center text-[12px] leading-relaxed text-muted">
        By saving, you confirm you&apos;re at least {brand.legal.minimumAge} and agree to our{" "}
        <Link href="/terms" className="underline-offset-2 hover:underline">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline-offset-2 hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
