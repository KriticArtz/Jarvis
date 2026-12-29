/*
 * Every integration Arovenna plans, with an honest state for each. "Connected"
 * is never decided here: only a real connection row can say that. This list
 * says whether connecting is possible at all on this server today.
 *
 *   available       built and configured: the user can connect it
 *   setup_required  built, but this server is missing its keys
 *   coming_soon     planned, not built yet
 *   via             no direct connection; data arrives through another source
 */

export type IntegrationArea = "calendar" | "health" | "banking" | "ai" | "notifications";
export type Availability = "available" | "setup_required" | "coming_soon" | "via";

export interface PlannedIntegration {
  key: string;
  name: string;
  area: IntegrationArea;
  description: string;
  availability: Availability;
  /** For "via": what it comes through. For others: a short extra line. */
  note?: string;
  /** A service of the app itself, not an account the user connects ("Available" when configured). */
  system?: boolean;
  /** Where the user connects or manages it, when it can be connected. */
  href?: string;
}

export interface ServerCapabilities {
  google: boolean;
  plaid: boolean;
  openai: boolean;
  twilio: boolean;
  resend: boolean;
}

export const AREA_LABEL: Record<IntegrationArea, string> = {
  calendar: "Calendar",
  health: "Health",
  banking: "Banking",
  ai: "AI",
  notifications: "Notifications",
};

const when = (ok: boolean): Availability => (ok ? "available" : "setup_required");

export function integrationCatalog(caps: ServerCapabilities): PlannedIntegration[] {
  return [
    { key: "google_calendar", name: "Google Calendar", area: "calendar", description: "Two-way sync of your events, so plans fit around real commitments.", availability: when(caps.google), href: "/settings#integrations" },
    { key: "outlook_calendar", name: "Outlook Calendar", area: "calendar", description: "Microsoft 365 and Outlook.com calendars.", availability: "coming_soon" },
    { key: "apple_calendar", name: "Apple Calendar", area: "calendar", description: "iCloud calendars, read on your iPhone by the Arovenna app.", availability: "available", note: "Connect in the Arovenna app on your iPhone.", href: "/calendar" },
    { key: "apple_health", name: "Apple Health", area: "health", description: "Steps, activity, sleep and workouts from your iPhone and Apple Watch.", availability: "available", note: "Connect in the Arovenna app on your iPhone.", href: "/health#connections" },
    { key: "health_connect", name: "Health Connect", area: "health", description: "Steps, activity, sleep and workouts on Android.", availability: "available", note: "Connect in the Arovenna app on your Android phone.", href: "/health#connections" },
    { key: "samsung_health", name: "Samsung Health", area: "health", description: "Samsung phones and Galaxy Watch.", availability: "via", note: "Through Health Connect on Android." },
    { key: "fitbit", name: "Fitbit", area: "health", description: "Activity and sleep from Fitbit devices.", availability: "coming_soon" },
    { key: "garmin", name: "Garmin", area: "health", description: "Workouts, steps and sleep from Garmin Connect.", availability: "coming_soon" },
    { key: "oura", name: "Oura", area: "health", description: "Sleep and readiness from the Oura ring.", availability: "coming_soon" },
    { key: "plaid", name: "Bank accounts (Plaid)", area: "banking", description: "Balances and transactions from your bank, read-only.", availability: when(caps.plaid), href: "/money" },
    { key: "openai", name: "AI advisor", area: "ai", description: "Planning, chat, check-ins and reviews written by your advisor.", availability: caps.openai ? "available" : "setup_required", system: true },
    { key: "sms", name: "Text messages", area: "notifications", description: "Morning and evening check-ins and task reminders by text.", availability: when(caps.twilio), href: "/settings#sms" },
    { key: "email", name: "Email", area: "notifications", description: "Check-ins by email that you can reply to.", availability: when(caps.resend), href: "/settings#email-checkins" },
    { key: "push", name: "Push notifications", area: "notifications", description: "Reminders and your daily next step on your phone and desktop.", availability: "available", href: "/notifications#push" },
  ];
}

export const AVAILABILITY_LABEL: Record<Availability, string> = {
  available: "Connect account",
  setup_required: "Setup required",
  coming_soon: "Coming soon",
  via: "Through another app",
};
