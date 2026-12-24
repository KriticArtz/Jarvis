import type { SVGProps } from "react";

/*
 * Arovenna's navigation icons: one family drawn on a 24px grid with a 1.6
 * stroke, rounded joins, and a mountain/summit motif where it fits (Goals is
 * a peak with a flag, Today's home sits under a ridge line). `filled` is the
 * selected state: the same outline with a soft fill, so the active tab reads
 * by shape as well as color.
 */
type IconProps = SVGProps<SVGSVGElement> & { filled?: boolean };

function Base({ filled, children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={filled ? 1.8 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-filled={filled ? "" : undefined}
      {...props}
    >
      {children}
    </svg>
  );
}

const fill = (filled?: boolean) => (filled ? { fill: "currentColor", fillOpacity: 0.18 } : {});

export function TodayIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M4 10.6 12 4l8 6.6V19a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 19z" {...fill(p.filled)} />
      <path d="M9.5 20.2v-5.4h5v5.4" />
    </Base>
  );
}

export function GoalsIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M2.8 20 9.4 9.6l3.1 4.4 2.3-3.2L21.2 20z" {...fill(p.filled)} />
      <path d="M9.4 9.6V3.6l4.2 1.6-4.2 1.6" />
    </Base>
  );
}

export function PlanIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="3.6" y="5" width="16.8" height="15.2" rx="2.4" {...fill(p.filled)} />
      <path d="M3.6 9.6h16.8M8.2 3v3.6M15.8 3v3.6" />
      <path d="M8 13.6h2.4M13.6 13.6H16M8 16.8h2.4" />
    </Base>
  );
}

export function AdvisorIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M12 2.8c.6 4.6 2.9 7 8.2 8.2v.1c-5.3 1.2-7.6 3.6-8.2 8.2h-.1c-.6-4.6-2.9-7-8.1-8.2V11c5.2-1.2 7.5-3.6 8.1-8.2z" {...fill(p.filled)} />
      <path d="M18.6 2.8v3M17.1 4.3h3" />
    </Base>
  );
}

export function HealthIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M12 20s-7.8-4.6-7.8-10.2A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.8 2.6C19.8 15.4 12 20 12 20z" {...fill(p.filled)} />
      <path d="M6.2 12.4h3l1.4-2.4 2.2 4.4 1.4-2h3.6" />
    </Base>
  );
}

export function FinancesIcon(p: IconProps) {
  return (
    <Base {...p}>
      <ellipse cx="12" cy="6" rx="7" ry="2.6" {...fill(p.filled)} />
      <path d="M5 6v4.4c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6" />
      <path d="M5 10.4v4.4c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-4.4" />
      <path d="M5 14.8v3c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-3" />
    </Base>
  );
}

export function ProgressIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="4" y="12.4" width="3.6" height="7.6" rx="1" {...fill(p.filled)} />
      <rect x="10.2" y="8" width="3.6" height="12" rx="1" {...fill(p.filled)} />
      <rect x="16.4" y="3.6" width="3.6" height="16.4" rx="1" {...fill(p.filled)} />
    </Base>
  );
}

export function MoreIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="3.8" y="3.8" width="6.8" height="6.8" rx="2" {...fill(p.filled)} />
      <rect x="13.4" y="3.8" width="6.8" height="6.8" rx="2" />
      <rect x="3.8" y="13.4" width="6.8" height="6.8" rx="2" />
      <rect x="13.4" y="13.4" width="6.8" height="6.8" rx="2" {...fill(p.filled)} />
    </Base>
  );
}

export function SettingsIcon(p: IconProps) {
  return (
    <Base {...p}>
      <circle cx="12" cy="8.4" r="3.8" {...fill(p.filled)} />
      <path d="M4.6 20.2c.9-3.6 3.9-5.6 7.4-5.6s6.5 2 7.4 5.6" />
    </Base>
  );
}

export function NotificationsIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path d="M6.2 16.4V11a5.8 5.8 0 0 1 11.6 0v5.4l1.5 2H4.7Z" {...fill(p.filled)} />
      <path d="M10 20.6a2.2 2.2 0 0 0 4 0" />
    </Base>
  );
}

export type NavIcon = (p: IconProps) => React.JSX.Element;
