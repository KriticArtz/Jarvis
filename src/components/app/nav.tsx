"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { brand } from "@/config/brand";
import { LogoMark } from "@/components/logo";
import { Sheet } from "@/components/ui/sheet";
import { isActivePath, MOBILE_PRIORITY, NAV, NOTIFICATIONS_NAV, SETTINGS_NAV, type NavKey } from "@/lib/ui/navigation";
import {
  AdvisorIcon,
  FinancesIcon,
  HealthIcon,
  MoreIcon,
  NotificationsIcon,
  PlanIcon,
  ProgressIcon,
  SettingsIcon,
  TodayIcon,
  type NavIcon,
} from "@/components/brand/icons";

/*
 * Primary navigation: Home · Advisor · Life · Health · Finances · Progress.
 * Desktop and tablet get a rail with all six (Alerts and Settings at the
 * foot). Phones get a floating tab bar with Home, Life, Advisor and Progress
 * plus More, which opens the other destinations, so the bar never crowds.
 * The active destination is marked three ways: a filled icon, a gold
 * underline glow and a bolder label.
 */
const ICONS: Record<NavKey, NavIcon> = {
  today: TodayIcon,
  plan: PlanIcon,
  advisor: AdvisorIcon,
  health: HealthIcon,
  finances: FinancesIcon,
  progress: ProgressIcon,
  notifications: NotificationsIcon,
  settings: SettingsIcon,
};

interface Item {
  id: NavKey;
  href: string;
  label: string;
  Icon: NavIcon;
  active: boolean;
}

/** Tabs they moved out of the menu (Customize on Home) go under More. */
function useNav(hidden: readonly string[] = []): { items: Item[]; tucked: Item[]; settings: Item; alerts: Item } {
  const pathname = usePathname();
  const map = (n: (typeof NAV)[number]): Item => ({
    id: n.key,
    href: n.href,
    label: n.label,
    Icon: ICONS[n.key],
    active: isActivePath(pathname, n.match),
  });
  const all = NAV.map(map);
  return { items: all.filter((i) => !hidden.includes(i.id)), tucked: all.filter((i) => hidden.includes(i.id)), settings: map(SETTINGS_NAV), alerts: map(NOTIFICATIONS_NAV) };
}

/** Desktop and tablet: a slim rail, icons over small labels. */
export function NavRail({ offsetTop = false, hiddenTabs = [] }: { offsetTop?: boolean; hiddenTabs?: readonly string[] }) {
  const { items, tucked, settings, alerts } = useNav(hiddenTabs);
  const [more, setMore] = useState(false);
  return (
    <nav
      aria-label="Main"
      className={cn(
        "fixed bottom-0 left-0 z-30 hidden w-[88px] flex-col items-center border-r border-hairline bg-background/75 pb-5 backdrop-blur-xl md:flex",
        offsetTop ? "top-10" : "top-0",
      )}
    >
      <Link
        href="/dashboard"
        aria-label={`${brand.name} — Home`}
        className="mb-6 mt-6 rounded-[30%] transition-transform duration-(--dur-2) ease-soft hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
      >
        <LogoMark className="size-9" />
      </Link>
      <ul className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto">
        {items.map((item) => (
          <li key={item.id}>
            <RailLink {...item} />
          </li>
        ))}
        {tucked.length ? (
          <li>
            <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" aria-expanded={more} className="group flex w-[76px] flex-col items-center gap-1 rounded-tile py-1.5 focus-visible:outline-none">
              <span className={cn("nav-pill relative flex h-10 w-12 items-center justify-center rounded-[14px] text-subtle group-hover:bg-surface-2 group-hover:text-foreground group-focus-visible:ring-4 group-focus-visible:ring-ring", tucked.some((i) => i.active) && "nav-pill-active text-accent")}>
                <MoreIcon className="size-[22px]" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-muted group-hover:text-foreground">More</span>
            </button>
          </li>
        ) : null}
      </ul>
      <RailLink {...alerts} />
      <RailLink {...settings} />
      <MoreSheet open={more} onClose={() => setMore(false)} items={tucked} />
    </nav>
  );
}

function RailLink({ href, label, Icon, active }: Item) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className="group flex w-[76px] flex-col items-center gap-1 rounded-tile py-1.5 focus-visible:outline-none">
      <span
        className={cn(
          "nav-pill relative flex h-10 w-12 items-center justify-center rounded-[14px] transition-[background-color,color,box-shadow] duration-(--dur-2) ease-soft",
          "group-focus-visible:ring-4 group-focus-visible:ring-ring",
          active ? "nav-pill-active text-accent" : "text-subtle group-hover:bg-surface-2 group-hover:text-foreground",
        )}
      >
        <Icon className="size-[22px]" filled={active} />
      </span>
      <span className={cn("max-w-full truncate px-1 text-[11px] leading-tight transition-colors duration-(--dur-2)", active ? "font-semibold text-foreground" : "font-medium text-muted group-hover:text-foreground")}>
        {label}
      </span>
    </Link>
  );
}

/** Phones: a floating tab bar. */
export function TabBar({ hiddenTabs = [] }: { hiddenTabs?: readonly string[] }) {
  const { items, tucked, settings, alerts } = useNav(hiddenTabs);
  const [more, setMore] = useState(false);
  // Four tabs: the first four they kept, in this order; the rest under More.
  const barKeys = MOBILE_PRIORITY.filter((k) => items.some((i) => i.id === k)).slice(0, 4);
  const tabs = barKeys.map((k) => items.find((i) => i.id === k)!);
  const rest = [...items.filter((i) => !barKeys.includes(i.id)), ...tucked, alerts, settings];
  const moreActive = rest.some((i) => i.active);
  return (
    <>
      <nav aria-label="Main" className="app-bottom-nav fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] md:hidden">
        <ul className="tabbar mx-auto grid max-w-md grid-cols-5 rounded-[26px] px-1.5 py-1.5">
          {tabs.map((t) => (
            <li key={t.id}>
              <TabLink {...t} />
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMore(true)}
              aria-haspopup="dialog"
              aria-expanded={more}
              className="group flex h-[58px] w-full flex-col items-center justify-center gap-1 rounded-[20px] focus-visible:outline-none"
            >
              <TabGlyph Icon={MoreIcon} active={moreActive} />
              <span className={cn("text-[10.5px] leading-none", moreActive ? "font-semibold text-foreground" : "font-medium text-muted")}>More</span>
            </button>
          </li>
        </ul>
      </nav>
      <MoreSheet open={more} onClose={() => setMore(false)} items={rest} />
    </>
  );
}

function TabGlyph({ Icon, active }: { Icon: NavIcon; active: boolean }) {
  return (
    <span
      className={cn(
        "relative flex h-8 w-12 items-center justify-center rounded-full transition-[color,transform,background-color] duration-(--dur-2) ease-soft group-active:scale-90",
        "group-focus-visible:ring-4 group-focus-visible:ring-ring",
        active ? "nav-pill-active text-accent" : "text-subtle",
      )}
    >
      <Icon className="size-[22px]" filled={active} />
    </span>
  );
}

function TabLink({ href, label, Icon, active }: Item) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className="group flex h-[58px] flex-col items-center justify-center gap-1 rounded-[20px] focus-visible:outline-none">
      <TabGlyph Icon={Icon} active={active} />
      <span className={cn("max-w-full truncate px-1 text-[10.5px] leading-none transition-colors duration-(--dur-2)", active ? "font-semibold text-foreground" : "font-medium text-muted")}>{label}</span>
    </Link>
  );
}

function MoreSheet({ open, onClose, items }: { open: boolean; onClose: () => void; items: Item[] }) {
  return (
    <Sheet open={open} onClose={onClose} title="More" size="sm">
      <ul className="grid grid-cols-2 gap-2.5 pb-2">
        {items.map((i) => (
          <li key={i.id}>
            <Link
              href={i.href}
              onClick={onClose}
              aria-current={i.active ? "page" : undefined}
              className={cn(
                "flex min-h-[88px] flex-col justify-between rounded-tile p-4 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
                i.active ? "bg-accent-soft text-foreground frame-gold" : "bg-surface-2/70 hover:bg-surface-2",
              )}
            >
              <i.Icon className={cn("size-6", i.active ? "text-accent" : "text-gold-ink")} filled={i.active} />
              <span className="text-[15px] font-semibold">{i.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
