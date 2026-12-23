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
    };
  }
}

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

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
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !scriptReady || !turnstileRef.current || widgetId.current || !window.turnstile) return;
    widgetId.current = window.turnstile.render(turnstileRef.current, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: tone,
      size: "flexible",
      callback: (token: string) => setTurnstileToken(token),
      "expired-callback": () => setTurnstileToken(null),
    });
  }, [scriptReady, tone]);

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
          turnstileToken,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        setStatus({ kind: "done" });
        return;
      }
      setStatus({ kind: "error", message: data.error ?? EARLY_ACCESS_ERRORS.unavailable });
      if (widgetId.current) window.turnstile?.reset(widgetId.current);
    } catch {
      setStatus({ kind: "error", message: EARLY_ACCESS_ERRORS.unavailable });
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
              <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="lazyOnload" onReady={() => setScriptReady(true)} />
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
