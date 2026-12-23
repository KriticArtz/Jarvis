"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Script from "next/script";
import { Check } from "lucide-react";
import { EARLY_ACCESS_COPY, EARLY_ACCESS_ERRORS, HONEYPOT_FIELD, type EarlyAccessSource } from "@/lib/waitlist/shared";
import styles from "./early-access.module.css";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
/** Must match TURNSTILE_ACTION on the server. */
const TURNSTILE_ACTION = "early-access";
/** How long a submit waits for Turnstile's background check before giving up. */
const TOKEN_WAIT_MS = 8000;

type Status = { kind: "idle" } | { kind: "submitting" } | { kind: "error"; message: string } | { kind: "done" };

/**
 * Early-access (waitlist) form. Posts to /api/early-access. Used on its own
 * page and inside the landing page's Get Early Access dialog.
 */
export function EarlyAccessForm({
  source = "page",
  tone = "dark",
  showIntro = true,
  headingLevel = 2,
}: {
  source?: EarlyAccessSource;
  tone?: "dark" | "light";
  showIntro?: boolean;
  headingLevel?: 1 | 2;
}) {
  const id = useId();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const turnstileRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  // Latest token, plus anyone waiting for one (a submit that arrived before the check finished).
  const token = useRef<string | null>(null);
  const waiters = useRef<((t: string | null) => void)[]>([]);
  const [scriptReady, setScriptReady] = useState(false);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !scriptReady || !turnstileRef.current || widgetId.current || !window.turnstile) return;
    const settle = (t: string | null) => {
      token.current = t;
      if (t) waiters.current.splice(0).forEach((w) => w(t));
    };
    // "interaction-only": invisible for almost everyone; a checkbox appears only
    // when Cloudflare can't decide on its own.
    widgetId.current = window.turnstile.render(turnstileRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      action: TURNSTILE_ACTION,
      theme: tone,
      size: "flexible",
      appearance: "interaction-only",
      "refresh-expired": "auto",
      callback: (t: string) => settle(t),
      "expired-callback": () => settle(null),
      "error-callback": () => settle(null),
    });
    return () => {
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [scriptReady, tone]);

  /** The current Turnstile token, waiting briefly if the background check is still running. */
  function turnstileToken(): Promise<string | null> {
    if (!TURNSTILE_SITE_KEY || token.current) return Promise.resolve(token.current);
    return new Promise((resolve) => {
      const done = (t: string | null) => {
        clearTimeout(timer);
        resolve(t);
      };
      const timer = setTimeout(() => {
        waiters.current = waiters.current.filter((w) => w !== done);
        resolve(null);
      }, TOKEN_WAIT_MS);
      waiters.current.push(done);
    });
  }

  /** Tokens are single-use: after any submit, get a fresh one for the next try. */
  function resetTurnstile() {
    token.current = null;
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    if (!email || !event.currentTarget.email.validity.valid) {
      setStatus({ kind: "error", message: EARLY_ACCESS_ERRORS.email });
      return;
    }
    if (form.get("consent") !== "on") {
      setStatus({ kind: "error", message: EARLY_ACCESS_ERRORS.consent });
      return;
    }
    setStatus({ kind: "submitting" });
    const tsToken = await turnstileToken();
    if (TURNSTILE_SITE_KEY && !tsToken) {
      setStatus({ kind: "error", message: EARLY_ACCESS_ERRORS.verification });
      resetTurnstile();
      return;
    }
    try {
      const res = await fetch("/api/early-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          firstName: String(form.get("firstName") ?? ""),
          consent: true,
          source,
          [HONEYPOT_FIELD]: String(form.get(HONEYPOT_FIELD) ?? ""),
          turnstileToken: tsToken,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        setStatus({ kind: "done" });
        return;
      }
      setStatus({ kind: "error", message: data.error ?? EARLY_ACCESS_ERRORS.unavailable });
      resetTurnstile();
    } catch {
      setStatus({ kind: "error", message: EARLY_ACCESS_ERRORS.unavailable });
      resetTurnstile();
    }
  }

  const Heading = headingLevel === 1 ? "h1" : "h2";
  const busy = status.kind === "submitting";

  return (
    <div className={styles.root} data-tone={tone}>
      {showIntro && (
        <div className={styles.intro}>
          <Heading className={styles.title}>{EARLY_ACCESS_COPY.title}</Heading>
          <p className={styles.body}>{EARLY_ACCESS_COPY.body}</p>
        </div>
      )}

      {status.kind === "done" ? (
        <div className={styles.success} role="status">
          <span className={styles.successIcon} aria-hidden>
            <Check size={18} strokeWidth={2.2} />
          </span>
          <p>{EARLY_ACCESS_COPY.success}</p>
        </div>
      ) : (
        <form className={styles.form} onSubmit={onSubmit} noValidate aria-busy={busy}>
          <div className={styles.field}>
            <label htmlFor={`${id}-email`}>Email</label>
            <input id={`${id}-email`} name="email" type="email" required autoComplete="email" inputMode="email" maxLength={254} placeholder="you@example.com" disabled={busy} />
          </div>
          <div className={styles.field}>
            <label htmlFor={`${id}-name`}>
              First name <span className={styles.optional}>(optional)</span>
            </label>
            <input id={`${id}-name`} name="firstName" type="text" autoComplete="given-name" maxLength={80} disabled={busy} />
          </div>

          {/* Honeypot: hidden from people and assistive tech, filled only by bots. */}
          <div className={styles.honeypot} aria-hidden="true">
            <label htmlFor={`${id}-hp`}>Website</label>
            <input id={`${id}-hp`} name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" />
          </div>

          <label className={styles.consent}>
            <input name="consent" type="checkbox" required disabled={busy} />
            <span>{EARLY_ACCESS_COPY.consent}</span>
          </label>

          {TURNSTILE_SITE_KEY && (
            <>
              <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setScriptReady(true)} />
              <div ref={turnstileRef} className={styles.turnstile} />
            </>
          )}

          <button type="submit" className={styles.submit} disabled={busy}>
            {busy ? EARLY_ACCESS_COPY.submitting : EARLY_ACCESS_COPY.submit}
          </button>

          <p className={styles.error} role="alert">
            {status.kind === "error" ? status.message : ""}
          </p>
          <p className={styles.fineprint}>
            No payment, no account needed. We only use your email for launch updates. See our{" "}
            <a href="/privacy">Privacy Policy</a>.
          </p>
        </form>
      )}
    </div>
  );
}
