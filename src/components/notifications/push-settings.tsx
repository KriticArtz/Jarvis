"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/field";
import { inShell, onShellMessage, postToShell, type PushState } from "@/lib/shell";

type State = PushState | "loading" | "needs_install" | "not_configured" | "update_app";

const subscribe = () => () => {};

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function browserSupport(): "ok" | "unsupported" | "needs_install" {
  if (!("serviceWorker" in navigator) || !("Notification" in window)) {
    // iPhone and iPad only allow web push for apps added to the Home Screen.
    return /iPhone|iPad|iPod/.test(navigator.userAgent) ? "needs_install" : "unsupported";
  }
  return "PushManager" in window ? "ok" : /iPhone|iPad|iPod/.test(navigator.userAgent) ? "needs_install" : "unsupported";
}

async function browserState(vapidPublicKey: string | null): Promise<State> {
  const support = browserSupport();
  if (support !== "ok") return support === "needs_install" ? "needs_install" : "unavailable";
  if (!vapidPublicKey) return "not_configured";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

async function api(method: "POST" | "DELETE", path: string, body?: unknown): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(path, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  return { ok: res.ok, error: json.error };
}

const COPY: Record<State, { badge: string; tone: "neutral" | "success" | "warning"; body: string }> = {
  loading: { badge: "Checking", tone: "neutral", body: "Checking this device…" },
  on: { badge: "On", tone: "success", body: "Your reminders, today's next step and check-ins arrive on this device." },
  off: { badge: "Off", tone: "neutral", body: "Get your reminders, today's next step and check-ins as notifications on this device. Free, and you can turn them off any time." },
  blocked: { badge: "Blocked", tone: "warning", body: "Notifications are turned off for Arovenna in this device's settings. Allow them there, then come back." },
  unavailable: { badge: "Not available", tone: "neutral", body: "This browser can't show notifications. The Arovenna phone app can." },
  needs_install: { badge: "Add to Home Screen", tone: "neutral", body: "On iPhone and iPad, add Arovenna to your Home Screen first (Share, then Add to Home Screen) and open it from there, or use the Arovenna app." },
  update_app: { badge: "Update the app", tone: "neutral", body: "Update Arovenna from the App Store or Google Play to turn on notifications on this phone." },
  not_configured: { badge: "Phone app only", tone: "neutral", body: "Notifications in the browser aren't set up yet. They work in the Arovenna phone app." },
};

/**
 * Turn push on or off for the device in hand. In the phone app the native
 * layer owns the permission and token; in a browser this uses Web Push.
 * The state shown is always the device's real state, never assumed.
 */
export function PushSettings({ vapidPublicKey, deviceCount, blockedReason }: { vapidPublicKey: string | null; deviceCount: number; blockedReason: string | null }) {
  const shell = useSyncExternalStore(subscribe, inShell, () => false);
  const router = useRouter();
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);


  useEffect(() => {
    if (blockedReason) return;
    if (shell) {
      const off = onShellMessage((m) => {
        if (m.type !== "push:status") return;
        setState(m.state);
        setBusy(false);
        router.refresh();
        if (m.message) setMsg({ ok: m.state === "on", text: m.message });
      });
      postToShell({ type: "push:get" });
      // An older version of the app doesn't answer: say so instead of "Checking" forever.
      const timer = setTimeout(() => setState((s) => (s === "loading" ? "update_app" : s)), 4000);
      return () => {
        off();
        clearTimeout(timer);
      };
    }
    let live = true;
    void browserState(vapidPublicKey)
      .catch((): State => "unavailable")
      .then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [shell, blockedReason, vapidPublicKey, router]);

  async function enable() {
    setMsg(null);
    if (shell) {
      setBusy(true);
      postToShell({ type: "push:enable" });
      return;
    }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey!) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const res = await api("POST", "/api/push/devices", { kind: "web", endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth }, label: browserLabel() });
      if (!res.ok) {
        await sub.unsubscribe().catch(() => null);
        setMsg({ ok: false, text: res.error ?? "Couldn't turn on notifications. Please try again." });
        setState("off");
        return;
      }
      setState("on");
      setMsg({ ok: true, text: "Notifications are on for this browser." });
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "Couldn't turn on notifications in this browser. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setMsg(null);
    if (shell) {
      setBusy(true);
      postToShell({ type: "push:disable" });
      return;
    }
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await api("DELETE", "/api/push/devices", { token: sub.endpoint });
        await sub.unsubscribe();
      }
      setState("off");
      setMsg({ ok: true, text: "Notifications are off for this browser." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setMsg(null);
    setBusy(true);
    try {
      const res = await api("POST", "/api/push/test");
      setMsg(res.ok ? { ok: true, text: "Sent. It should arrive in a few seconds." } : { ok: false, text: res.error ?? "The test couldn't be sent." });
    } finally {
      setBusy(false);
    }
  }

  if (blockedReason) {
    return <p className="text-[14px] text-muted">{blockedReason}</p>;
  }

  const copy = COPY[state];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[14px] leading-relaxed text-muted">{copy.body}</p>
        <Badge tone={copy.tone} className="shrink-0">
          {copy.badge}
        </Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        {state === "off" ? (
          <Button size="sm" disabled={busy} onClick={() => void enable()}>
            Turn on notifications
          </Button>
        ) : null}
        {state === "on" ? (
          <>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void test()}>
              Send a test
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void disable()}>
              Turn off on this device
            </Button>
          </>
        ) : null}
      </div>
      {deviceCount > 0 ? (
        <p className="text-[12.5px] text-muted">
          On for {deviceCount} device{deviceCount === 1 ? "" : "s"} in your account.
        </p>
      ) : null}
      {msg ? <FormMessage tone={msg.ok ? "success" : "error"}>{msg.text}</FormMessage> : null}
    </div>
  );
}

function browserLabel(): string {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) && !/iPhone|iPad/.test(ua) ? "Mac" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : "Browser";
  const app = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return `${app ? `${app} on ` : ""}${os}`.slice(0, 80);
}
