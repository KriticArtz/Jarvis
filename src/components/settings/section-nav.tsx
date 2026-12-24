"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

const SECTIONS = [
  { id: "your-ai", label: "Your AI" },
  { id: "appearance", label: "Appearance" },
  { id: "integrations", label: "Integrations" },
  { id: "email-checkins", label: "Email check-ins" },
  { id: "sms", label: "Text messages" },
  { id: "profile", label: "Profile" },
  { id: "schedule", label: "Schedule" },
  { id: "memory", label: "Memory" },
  { id: "privacy", label: "Privacy & data" },
  { id: "plan", label: "Plan & billing" },
  { id: "account", label: "Account" },
];

/**
 * Desktop only: a sticky list of the settings sections beside the cards,
 * marking the one in view. Phones scroll the cards as before.
 */
export function SettingsSectionNav() {
  const [current, setCurrent] = useState<string>(SECTIONS[0].id);
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setCurrent(visible.target.id);
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return (
    <nav aria-label="Settings sections" className="sticky top-10 hidden lg:block">
      <ul className="flex flex-col gap-0.5 border-l border-hairline">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={current === s.id ? "location" : undefined}
              className={cn(
                "-ml-px block border-l-2 py-1.5 pl-4 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
                current === s.id ? "border-[var(--gold)] font-semibold text-foreground" : "border-transparent text-muted hover:text-foreground",
              )}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
