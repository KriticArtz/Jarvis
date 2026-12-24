"use client";

import { useOptimistic, useState, useTransition } from "react";
import { SlidersHorizontal } from "lucide-react";
import { saveHomeLayout } from "@/lib/actions/profile";
import { HOME_SECTIONS, MENU_TABS, type HomeLayout, type HomeSection, type MenuTab } from "@/lib/home-layout";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/**
 * Customize: choose which parts of Home and which menu tabs you see. Each
 * switch saves to the account right away, so the same layout follows you to
 * every device. Hidden tabs stay one tap away under More.
 */
export function CustomizeHome({ layout }: { layout: HomeLayout }) {
  const [open, setOpen] = useState(false);
  const [current, apply] = useOptimistic(layout, (_: HomeLayout, next: HomeLayout) => next);
  const [, start] = useTransition();
  const toast = useToast();

  const save = (next: HomeLayout) =>
    start(async () => {
      apply(next);
      const res = await saveHomeLayout(next);
      if (!res.ok) toast({ title: "Couldn't save that", description: "Your layout wasn't changed.", tone: "danger" });
    });
  const toggle = <K extends "hidden" | "tabs_hidden">(list: K, key: K extends "hidden" ? HomeSection : MenuTab, on: boolean) => {
    const items = current[list] as string[];
    save({ ...current, [list]: on ? items.filter((k) => k !== key) : [...items, key] });
  };
  const changed = current.hidden.length + current.tabs_hidden.length;

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Customize Home">
        <SlidersHorizontal className="size-4" aria-hidden /> <span className="hidden sm:inline">Customize</span>
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Customize"
        description="Choose what you see. It's saved to your account, so every device matches."
        footer={
          changed ? (
            <Button variant="ghost" onClick={() => save({ hidden: [], tabs_hidden: [] })}>
              Show everything again
            </Button>
          ) : null
        }
      >
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">On Home</h3>
        <ul className="mt-1 flex flex-col">
          {HOME_SECTIONS.map((s) => {
            const on = !current.hidden.includes(s.key);
            return (
              <li key={s.key} className="flex min-h-14 items-center justify-between gap-4 border-b border-hairline py-2 last:border-b-0">
                <span className="min-w-0">
                  <span id={`cz-${s.key}`} className="block text-[15px] font-medium">
                    {s.label}
                  </span>
                  <span className="block text-[13px] text-muted">{s.hint}</span>
                </span>
                <Switch checked={on} onCheckedChange={(v) => toggle("hidden", s.key, v)} aria-labelledby={`cz-${s.key}`} />
              </li>
            );
          })}
        </ul>
        <h3 className="mt-6 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">In the menu</h3>
        <p className="mt-1 text-[13px] text-muted">Home and your Advisor always stay. Tabs you turn off move under More.</p>
        <ul className="mt-1 flex flex-col pb-2">
          {MENU_TABS.map((t) => {
            const on = !current.tabs_hidden.includes(t.key);
            return (
              <li key={t.key} className="flex min-h-12 items-center justify-between gap-4 border-b border-hairline py-2 last:border-b-0">
                <span id={`cz-tab-${t.key}`} className="text-[15px] font-medium">
                  {t.label}
                </span>
                <Switch checked={on} onCheckedChange={(v) => toggle("tabs_hidden", t.key, v)} aria-labelledby={`cz-tab-${t.key}`} />
              </li>
            );
          })}
        </ul>
      </Sheet>
    </>
  );
}
