import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "../auth-form";
import { signUp } from "../actions";
import { brand } from "@/config/brand";
import { StartGuest } from "../start-guest";

export const metadata: Metadata = { title: "Start your climb" };

export default function SignupPage() {
  return (
    <>
      <h1 className="type-display text-[36px] leading-tight">Start your climb</h1>
      <p className="mb-6 mt-1 text-muted">About a minute to your first plan. Save it with your email at the end.</p>
      <StartGuest />
      <div className="my-6 flex items-center gap-3 text-[12px] font-medium uppercase tracking-[0.14em] text-muted" aria-hidden>
        <span className="h-px flex-1 bg-hairline" /> or create your account now <span className="h-px flex-1 bg-hairline" />
      </div>
      <AuthForm mode="signup" action={signUp} />
      <p className="mt-4 text-center text-[13px] leading-relaxed text-muted">
        By creating an account, you confirm you&apos;re at least {brand.legal.minimumAge} and agree to our{" "}
        <Link href="/terms" className="font-medium text-foreground/80 underline-offset-2 hover:underline">
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="font-medium text-foreground/80 underline-offset-2 hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}
