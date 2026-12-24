"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Cormorant_Garamond } from "next/font/google";
import { X } from "lucide-react";
import { EarlyAccessForm } from "@/components/early-access/early-access-form";
import type { EarlyAccessSource } from "@/lib/waitlist/shared";
import { AscentNav, AscentSections } from "./ascent-markup";
import dialogStyles from "./early-access-dialog.module.css";
import "./ascent.css";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", weight: ["500", "600"], style: ["normal", "italic"], subsets: ["latin"] });

/** Where the page's scene assets live (elevation grids, moon and surface textures, app screenshots). */
const ASSETS = "/landing/ascent/";

/** Same key the runtime uses to remember the visitor's choice. */
const APPEARANCE_BOOT = `try{if(localStorage.getItem("arovenna-appearance")==="light")document.currentScript.parentElement.classList.add("light")}catch(e){}`;

/** The static page, rendered once. The runtime owns the DOM inside it from then on. */
const Page = memo(function Page() {
  return (
    <>
      <canvas id="gl" aria-hidden="true" />
      <div id="scrim" aria-hidden="true" />
      <div id="veil" aria-hidden="true" />
      <div id="glow" aria-hidden="true" />
      <AscentNav />
      <main id="page">
        <AscentSections />
      </main>
    </>
  );
});

/**
 * The public landing page: a scroll-driven climb through a real alpine range under the moon (dark appearance)
 * or the sun (light appearance), with the product demos along the way. Get Early Access opens the real
 * early-access form, which posts to /api/early-access.
 */
export function AscentLanding() {
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [ea, setEa] = useState<{ source: EarlyAccessSource; key: number } | null>(null);
  const [tone, setTone] = useState<"dark" | "light">("dark");

  const openEarlyAccess = useCallback((source: string) => {
    const s = (["nav", "hero", "summit"].includes(source) ? source : "page") as EarlyAccessSource;
    setTone(root.current?.dataset.tone === "light" ? "light" : "dark");
    setEa({ source: s, key: Date.now() });
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!ea || !d || d.open) return;
    // The review recorder draws its own pointer above the page, so it opens the dialog without the top layer.
    if ((window as unknown as { __REC?: number }).__REC) d.show();
    else d.showModal();
  }, [ea]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let stopRuntime: (() => void) | undefined;
    let stopScene: (() => void) | undefined;
    let cancelled = false;
    import("./runtime.js").then(({ startAscent }) => {
      if (cancelled) return;
      stopRuntime = startAscent(el, { openEarlyAccess, assets: ASSETS });
      // WebGL is an enhancement: without it the page keeps its colour field and every section still works.
      import("./scene.js")
        .then(({ startScene }) => startScene(el.querySelector("#gl"), ASSETS))
        .then((stop) => {
          if (cancelled) stop?.();
          else stopScene = stop;
        })
        .catch(() => el.classList.add("no-webgl"));
    });
    return () => {
      cancelled = true;
      stopRuntime?.();
      stopScene?.();
    };
  }, [openEarlyAccess]);

  return (
    <div className={cormorant.variable}>
      {/* The saved appearance is applied before first paint; the runtime then takes over. */}
      <div ref={root} className="asc" suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT }} />
        <Page />
      </div>
      <dialog
        ref={dialog}
        className={dialogStyles.dialog}
        data-tone={tone}
        aria-label="Get Early Access"
        onClose={() => setEa(null)}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        {ea && (
          <div className={dialogStyles.body}>
            <button type="button" className={dialogStyles.close} aria-label="Close" onClick={() => dialog.current?.close()}>
              <X size={18} aria-hidden />
            </button>
            <EarlyAccessForm key={ea.key} source={ea.source} tone={tone} />
          </div>
        )}
      </dialog>
      {ea && <div className={dialogStyles.recBackdrop} aria-hidden />}
    </div>
  );
}
