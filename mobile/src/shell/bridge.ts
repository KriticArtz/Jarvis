/*
 * The phone side of the web ↔ native bridge. The web side is
 * src/lib/shell.ts in the web app; keep the two in step. Everything that
 * arrives from the web view is validated here before the app acts on it.
 */
export type PushState = "on" | "off" | "blocked" | "unavailable";

export interface ShellTab {
  key: string;
  label: string;
  href: string;
  active: boolean;
}

export type FromWeb =
  | { type: "nav"; tabs: ShellTab[]; more: ShellTab[] }
  | { type: "share"; title?: string; text: string; url?: string }
  | { type: "push:get" }
  | { type: "push:enable" }
  | { type: "push:disable" }
  | { type: "push:test" }
  /** From /upgrade and /billing (the plans work): buy Pro in the store, or manage it. */
  | { type: "arovenna:subscribe"; interval: "month" | "year" }
  | { type: "arovenna:manage-subscription" };

export type ToWeb = { type: "navigate"; href: string } | { type: "push:status"; state: PushState; message?: string };

const isStr = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
/** Same-site app paths only: never another origin or a protocol-relative URL. */
export const isAppHref = (v: unknown): v is string => isStr(v, 300) && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\");

function tab(v: unknown): ShellTab | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  if (!isStr(t.key, 40) || !isStr(t.label, 40) || !isAppHref(t.href)) return null;
  return { key: t.key, label: t.label, href: t.href, active: t.active === true };
}

function tabs(v: unknown): ShellTab[] | null {
  if (!Array.isArray(v) || v.length > 12) return null;
  const out = v.map(tab);
  return out.every((t): t is ShellTab => t !== null) ? out : null;
}

/** Parse a message posted by the web app; anything unexpected is ignored (null). */
export function parseFromWeb(raw: string): FromWeb | null {
  if (raw.length > 8000) return null;
  let m: Record<string, unknown>;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object") return null;
    m = v as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (m.type) {
    case "nav": {
      const t = tabs(m.tabs);
      const more = tabs(m.more);
      return t && more ? { type: "nav", tabs: t, more } : null;
    }
    case "share": {
      if (!isStr(m.text, 1000) || !m.text) return null;
      const url = isStr(m.url, 500) && /^https:\/\//.test(m.url) ? m.url : undefined;
      return { type: "share", text: m.text, title: isStr(m.title, 120) ? m.title : undefined, url };
    }
    case "arovenna:subscribe":
      return m.interval === "month" || m.interval === "year" ? { type: "arovenna:subscribe", interval: m.interval } : null;
    case "arovenna:manage-subscription":
      return { type: "arovenna:manage-subscription" };
    case "push:get":
    case "push:enable":
    case "push:disable":
    case "push:test":
      return { type: m.type };
    default:
      return null;
  }
}

/** JavaScript that delivers a message to the web app (it listens for "arovenna:native"). */
export function injectToWeb(message: ToWeb): string {
  return `window.dispatchEvent(new CustomEvent("arovenna:native",{detail:${JSON.stringify(message)}}));true;`;
}
