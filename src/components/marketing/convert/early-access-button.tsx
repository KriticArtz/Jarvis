"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { EarlyAccessForm } from "@/components/early-access/early-access-form";
import type { EarlyAccessSource } from "@/lib/waitlist/shared";
import dialogStyles from "../ascent/early-access-dialog.module.css";

/**
 * The page's primary action: opens the real early-access form (posts to /api/early-access) in a dialog.
 * Without JavaScript it is a plain link to /early-access.
 */
export function EarlyAccessButton({ source, size = "lg", label = "Get early access" }: { source: EarlyAccessSource; size?: "sm" | "lg"; label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState<number | null>(null);

  useEffect(() => {
    if (key !== null && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [key]);

  return (
    <>
      <a
        href="/early-access"
        className={`lp-btn lp-btn-gold ${size === "sm" ? "lp-btn-sm" : ""}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          setKey(Date.now());
        }}
      >
        {label}
        <span aria-hidden className="lp-arrow">&rarr;</span>
      </a>
      {key !== null ? (
        <dialog
          ref={dialog}
          className={dialogStyles.dialog}
          data-tone="light"
          aria-label="Get early access"
          onClose={() => setKey(null)}
          onClick={(e) => {
            if (e.target === dialog.current) dialog.current?.close();
          }}
        >
          <div className={dialogStyles.body}>
            <button type="button" className={dialogStyles.close} aria-label="Close" onClick={() => dialog.current?.close()}>
              <X size={18} aria-hidden />
            </button>
            <EarlyAccessForm key={key} source={source} tone="light" />
          </div>
        </dialog>
      ) : null}
    </>
  );
}
