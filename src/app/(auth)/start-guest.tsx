"use client";

import { useActionState } from "react";
import { ArrowRight } from "lucide-react";
import { FormMessage } from "@/components/ui/field";
import { startGuestAscent, type AuthState } from "./actions";

/** Begin The Ascent before creating an account; the account is saved at the summit. */
export function StartGuest() {
  const [state, action, pending] = useActionState<AuthState, FormData>(() => startGuestAscent(), {});
  return (
    <form action={action}>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(180deg,#e8d3a2,#c9a660)] text-[16px] font-semibold text-[#15281f] shadow-[0_10px_24px_-12px_rgba(201,166,96,0.8)] transition-transform active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
      >
        {pending ? "Starting…" : "Start your climb"} {pending ? null : <ArrowRight className="size-4" aria-hidden />}
      </button>
      <p className="mt-2 text-center text-[13px] text-muted">No account needed yet. Make your plan first, then save it with your email.</p>
      <FormMessage>{state.error}</FormMessage>
    </form>
  );
}
