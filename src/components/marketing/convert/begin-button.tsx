"use client";

import { useActionState } from "react";
import Link from "next/link";
import { startGuestAscent, type AuthState } from "@/app/(auth)/actions";

/**
 * The page's one primary action: start The Ascent as a guest (no account yet; it is saved at the summit).
 * Signed-in people are sent to their Home by the action itself.
 */
export function BeginButton({ size = "lg", id }: { size?: "sm" | "lg"; id?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(() => startGuestAscent(), {});
  return (
    <form action={action} className="lp-begin">
      <button type="submit" id={id} className={`lp-btn lp-btn-gold ${size === "sm" ? "lp-btn-sm" : ""}`} disabled={pending}>
        {pending ? "Starting…" : "Begin your ascent"}
        {pending ? null : <span aria-hidden> &rarr;</span>}
      </button>
      {state.error ? (
        <p className="lp-err" role="alert">
          {state.error} <Link href="/signup">Create an account</Link>
        </p>
      ) : null}
    </form>
  );
}
