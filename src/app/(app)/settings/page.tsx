import type { Metadata } from "next";
import { requireOnboardedUser } from "@/lib/auth";
import { brand } from "@/config/brand";
import { signOut } from "@/app/(auth)/actions";
import { emailMode, phoneVerificationMode, requirePhoneVerification, smsMode, supabaseServiceKey } from "@/lib/env";
import { getCommitments, getMemories, getNotificationPreferences } from "@/lib/data/queries";
import { canReceiveSms } from "@/lib/notifications/scheduler";
import type { NotificationRecord } from "@/lib/types/domain";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { ProfileForm } from "@/components/settings/profile-form";
import { ScheduleForm } from "@/components/schedule/schedule-form";
import { CommitmentsEditor } from "@/components/schedule/commitments-editor";
import { AssistantIdentityForm } from "@/components/settings/your-ai";
import { AppearanceSettings } from "@/components/settings/appearance";
import { IntegrationsSettings, type FitnessState } from "@/components/settings/integrations";
import { getConnections } from "@/lib/integrations/connections";
import { googleAccountLabel } from "@/lib/integrations/calendar/sync";
import { createAdminClient } from "@/lib/supabase/admin";
import { fitnessConnectionState } from "@/lib/integrations/fitness/status";
import { googleOAuthConfig, integrationsEncryptionKey } from "@/lib/env";
import { resolvePersonalization } from "@/lib/personalization";
import { PhoneForm } from "@/components/settings/phone-form";
import { MemoriesEditor } from "@/components/settings/memories";
import { NotificationPrefsForm, SmsActions } from "@/components/settings/notification-settings";
import { DemoControls } from "@/components/demo/demo-controls";
import { EmailScheduleForm, EmailSettings } from "@/components/settings/email-settings";
import { formatTime12 } from "@/lib/time";
import { DeleteAccount } from "@/components/settings/delete-account";
import { PhoneVerification } from "@/components/settings/phone-verification";
import Link from "next/link";
import { integrationCatalog } from "@/lib/integrations/catalog";
import { serverCapabilities } from "@/lib/integrations/capabilities";
import { IntegrationList, type LiveState } from "@/components/brand/integration-list";
import { SettingsSectionNav } from "@/components/settings/section-nav";
import { getEntitlement } from "@/lib/billing/entitlement";
import { PLAN_LIMITS } from "@/lib/billing/plans";

export const metadata: Metadata = { title: "Settings" };

const MODE_COPY = {
  live: { label: "Live", tone: "success", body: "Texts are delivered through Twilio." },
  test: { label: "Test mode", tone: "warning", body: "Texting isn't connected yet. Messages are recorded below so you can see what would be sent, but nothing is delivered to your phone." },
  disabled: { label: "Off", tone: "neutral", body: "Text messaging is disabled on this server." },
} as const;

const EMAIL_MODE_COPY = {
  live: { label: "Live", tone: "success" },
  test: { label: "Test mode", tone: "warning" },
  disabled: { label: "Off", tone: "neutral" },
} as const;

interface SentEmail {
  id: string;
  kind: "check_in" | "reply" | "test";
  subject: string;
  status: "queued" | "sent" | "failed" | "skipped" | "test";
  created_at: string;
}

/** "10:00 PM–7:00 AM", or null when quiet hours aren't set. */
function quietHoursLabel(start: string | null, end: string | null): string | null {
  return start && end && start.slice(0, 5) !== end.slice(0, 5) ? `${formatTime12(start.slice(0, 5))}–${formatTime12(end.slice(0, 5))}` : null;
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const { supabase, userId, email, profile, isDemo, isGuest } = await requireOnboardedUser();
  const plan = await getEntitlement(supabase, userId, isDemo ? "demo" : isGuest ? "guest" : "user");
  const [commitments, prefs, memories, notifications, connections, upcomingEvents, params, sentEmails, banks] = await Promise.all([
    getCommitments(supabase, userId),
    getNotificationPreferences(supabase, userId),
    getMemories(supabase, userId, 50),
    supabase.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
    getConnections(supabase, userId),
    supabase.from("calendar_events").select("id", { count: "exact", head: true }).eq("user_id", userId).neq("status", "cancelled").gte("ends_at", new Date().toISOString()),
    searchParams,
    supabase.from("email_outbound").select("id, kind, subject, status, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(5),
    supabase.from("financial_connections").select("status").eq("user_id", userId).eq("provider", "plaid"),
  ]);
  const syncedLabel = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString("en-US", { timeZone: profile.timezone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;
  const google = connections.find((c) => c.provider === "google_calendar");
  // Which Google account is connected (display only; a slow or failed lookup just omits it).
  const admin = !isDemo && google?.status === "connected" ? createAdminClient() : null;
  const googleAccount = admin
    ? await Promise.race([googleAccountLabel(admin, userId).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2500))])
    : null;
  const googleIssue = google?.status === "connected" && (google.lastError === "rate_limited" || google.lastError === "api_disabled" || google.lastError === "sync_failed") ? google.lastError : null;
  const fitness: FitnessState[] = (["apple_health", "health_connect"] as const).map((provider) => {
    const c = connections.find((x) => x.provider === provider);
    const { state, issue } = fitnessConnectionState(c ? { status: c.status, last_synced_at: c.lastSyncedAt, last_error: c.lastError, created_at: c.connectedAt } : null);
    return { provider, state, issue, lastSynced: syncedLabel(c?.lastSyncedAt ?? null) };
  });
  const mode = smsMode();
  const modeCopy = MODE_COPY[mode];
  const requireVerified = requirePhoneVerification();
  const verificationMode = phoneVerificationMode();
  const smsReady = canReceiveSms(profile, prefs, { requireVerified });
  const personalization = resolvePersonalization(profile);
  const mailMode = emailMode();
  const accountEmail = email ?? profile.email;
  const when = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: profile.timezone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const bankRows = banks.data ?? [];
  const live: Record<string, LiveState> = {
    google_calendar: google ? (google.status === "connected" ? "connected" : "needs_attention") : null,
    apple_calendar: connections.some((c) => c.provider === "apple_calendar" && c.status === "connected") ? "connected" : null,
    plaid: bankRows.length ? (bankRows.every((b) => b.status === "connected") ? "connected" : "needs_attention") : null,
    apple_health: fitness[0].state === "connected" || fitness[0].state === "syncing" ? "connected" : fitness[0].state === "needs_attention" ? "needs_attention" : null,
    health_connect: fitness[1].state === "connected" || fitness[1].state === "syncing" ? "connected" : fitness[1].state === "needs_attention" ? "needs_attention" : null,
  };
  const catalog = integrationCatalog(serverCapabilities()).filter((i) => i.area !== "notifications");
  const timezones = Intl.supportedValuesOf("timeZone");
  if (!timezones.includes(profile.timezone)) timezones.unshift(profile.timezone);

  return (
    <>
      <PageHeader title="Settings" subtitle={`Your AI, your account, and how ${personalization.assistantName} works with you.`} />
      <div className="grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
      <SettingsSectionNav />
      <div className="flex min-w-0 flex-col gap-5">
        <Card id="your-ai" className="bg-assistant">
          <CardHeader title="Your AI" subtitle="Name your assistant and choose how it talks to you. Changes apply everywhere — chat, plans, reviews and texts." />
          <AssistantIdentityForm name={personalization.assistantName} personality={personalization.personality} />
        </Card>

        <Card id="email-checkins">
          <CardHeader
            title="Email accountability"
            subtitle={`Let ${personalization.assistantName} check in by email when it matters.`}
            action={isDemo ? <Badge tone="accent">Your own account</Badge> : <Badge tone={EMAIL_MODE_COPY[mailMode].tone} className="whitespace-nowrap">{EMAIL_MODE_COPY[mailMode].label}</Badge>}
          />
          {isDemo ? (
            <p className="text-[15px] leading-relaxed text-muted">
              In your own account, {personalization.assistantName} can email you a short check-in and you can just reply. Email is turned off in this shared demo.
            </p>
          ) : (
            <>
              {mailMode === "test" ? (
                <p className="mb-4 rounded-xl bg-surface-2/70 px-3.5 py-2.5 text-sm text-muted">
                  Email isn&apos;t connected on this server yet: check-ins are recorded below but not delivered.
                </p>
              ) : null}
              <EmailSettings
                email={accountEmail}
                enabled={Boolean(prefs?.email_enabled)}
                canSend={mailMode !== "disabled" && Boolean(supabaseServiceKey())}
                assistantName={personalization.assistantName}
              />
              {prefs ? (
                <div className="mt-5 border-t border-hairline pt-5">
                  <h3 className="mb-3 text-sm font-semibold">When to check in</h3>
                  <EmailScheduleForm
                    schedule={prefs}
                    quietHours={quietHoursLabel(prefs.quiet_hours_start, prefs.quiet_hours_end)}
                    dailyCheckIns={plan.earlyAccess && plan.plan === "free" ? null : PLAN_LIMITS[plan.tier].checkInsPerDay}
                  />
                </div>
              ) : null}
              {sentEmails.data?.length ? (
                <div className="mt-5 border-t border-hairline pt-5">
                  <h3 className="mb-3 text-sm font-semibold">Recent emails</h3>
                  <ul className="flex flex-col gap-2">
                    {(sentEmails.data as SentEmail[]).map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-2/70 px-3.5 py-2.5 text-sm">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{m.subject}</span>
                          <span className="text-xs text-muted">
                            {when(m.created_at)} · {m.kind === "reply" ? "reply" : m.kind === "test" ? "test check-in" : "check-in"}
                          </span>
                        </span>
                        <Badge tone={m.status === "sent" ? "success" : m.status === "failed" ? "danger" : "neutral"}>{m.status === "test" ? "test — not sent" : m.status}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </Card>

        <Card id="appearance">
          <CardHeader title="Appearance" subtitle="Mode and color theme are independent — mix and match." />
          <AppearanceSettings theme={personalization.theme} appearance={personalization.appearance} />
        </Card>

        <Card id="integrations">
          <CardHeader title="Integrations" subtitle="Connect your calendar and your health data. Everything is private to you and can be disconnected anytime." />
          <IntegrationsSettings
            isDemo={isDemo}
            flash={typeof params.calendar === "string" ? params.calendar : null}
            calendar={{
              configured: Boolean(googleOAuthConfig() && integrationsEncryptionKey() && supabaseServiceKey()),
              status: google ? (google.status === "connected" ? "connected" : "error") : "not_connected",
              lastSynced: syncedLabel(google?.lastSyncedAt ?? null),
              upcoming: upcomingEvents.count ?? 0,
              writable: Boolean(google?.writable),
              account: googleAccount,
              issue: googleIssue,
            }}
            fitness={fitness}
          />
          <h3 className="type-eyebrow mb-3 mt-7">Everything Arovenna connects to</h3>
          <IntegrationList items={catalog} live={live} />
        </Card>

        <Card id="profile">
          <CardHeader title="Profile" />
          <ProfileForm name={profile.display_name ?? ""} email={email ?? profile.email} timezone={profile.timezone} timezones={timezones} />
        </Card>

        <Card id="schedule">
          <CardHeader title="Typical schedule" subtitle={`${personalization.assistantName} never plans over these.`} />
          <ScheduleForm profile={profile} />
          <div className="mt-6 border-t border-hairline pt-5">
            <h3 className="mb-3 text-sm font-semibold">Recurring commitments</h3>
            <CommitmentsEditor commitments={commitments} />
          </div>
        </Card>

        {isDemo ? (
          <Card id="sms">
            <CardHeader title="Text message check-ins" action={<Badge tone="accent">Your own account</Badge>} />
            <p className="text-[15px] leading-relaxed text-muted">
              In your own account, {personalization.assistantName} texts you — a morning question, a nudge before something you planned, an evening wrap-up — and
              you can reply to it like a friend. Texting is turned off in this shared demo so no messages go to real phones.
            </p>
          </Card>
        ) : (
        <Card id="sms">
          <CardHeader
            title="Text message check-ins"
            subtitle={modeCopy.body}
            action={<Badge tone={modeCopy.tone}>{modeCopy.label}</Badge>}
          />
          <div className="flex flex-col gap-6">
            <div>
              <p className="mb-3 text-sm">
                Status:{" "}
                <span className="font-medium">
                  {smsReady ? "You're opted in." : prefs?.sms_opted_out_at ? "You opted out by replying STOP." : "Not opted in."}
                </span>
              </p>
              <PhoneForm phone={profile.phone} consented={Boolean(prefs?.sms_enabled && prefs.sms_consent_at)} />
              {profile.phone && (verificationMode !== "off" || requireVerified || profile.phone_verified_at) ? (
                <div className="mt-4">
                  <PhoneVerification verified={Boolean(profile.phone_verified_at)} mode={verificationMode} required={requireVerified} />
                </div>
              ) : null}
            </div>
            {prefs ? (
              <div className="border-t border-hairline pt-5">
                <h3 className="mb-3 text-sm font-semibold">What to send</h3>
                <NotificationPrefsForm prefs={prefs} />
              </div>
            ) : null}
            <div className="border-t border-hairline pt-5">
              <SmsActions canSend={smsReady && mode !== "disabled" && Boolean(supabaseServiceKey())} />
            </div>
            {notifications.data?.length ? (
              <div className="border-t border-hairline pt-5">
                <h3 className="mb-3 text-sm font-semibold">Recent messages</h3>
                <ul className="flex flex-col gap-2">
                  {(notifications.data as NotificationRecord[]).map((n) => (
                    <li key={n.id} className="rounded-xl bg-surface-2/70 px-3.5 py-2.5 text-sm">
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted">
                        <span>
                          {new Date(n.created_at).toLocaleString("en-US", { timeZone: profile.timezone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                        </span>
                        <Badge tone={n.status === "sent" ? "success" : n.status === "failed" ? "danger" : "neutral"}>{n.status === "test" ? "test — not sent" : n.status}</Badge>
                      </div>
                      {n.body}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </Card>

        )}

        <Card id="memory">
          <CardHeader title={`Things ${personalization.assistantName} should remember`} subtitle="Short facts or preferences it will always take into account." />
          <MemoriesEditor memories={memories} />
        </Card>

        <Card id="privacy">
          <CardHeader title="Privacy & data" subtitle="How your information is handled, and how to delete it." />
          <p className="text-[15px] text-muted">
            Read our{" "}
            <Link href="/privacy" className="font-medium text-accent hover:underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms" className="font-medium text-accent hover:underline">
              Terms of Service
            </Link>
            . To get a copy of your data or make another privacy request, see{" "}
            <Link href="/privacy-requests" className="font-medium text-accent hover:underline">
              Data Deletion &amp; Privacy Requests
            </Link>
            .
          </p>
          {!isDemo ? (
            <div className="mt-5 border-t border-hairline pt-5">
              <DeleteAccount requiresPassword={Boolean(email ?? profile.email)} />
            </div>
          ) : null}
        </Card>

        <Card id="plan">
          <CardHeader
            title="Plan & billing"
            action={<Badge tone={plan.plan === "pro" ? "accent" : "success"}>{plan.plan === "pro" ? "Pro" : plan.plan === "demo" ? "Demo" : "Free plan"}</Badge>}
          />
          <p className="text-[15px] text-muted">
            {plan.plan === "pro"
              ? "Pro is on. See your usage, renewal date and how to manage it."
              : plan.earlyAccess
                ? `Every feature is included until ${brand.name} launches. When plans start, you'll hear from us first; nothing is ever charged without your OK.`
                : "Free covers everything you do yourself, plus daily check-ins from the advisor. Pro adds the advisor all day, AI plans, texting and bank linking."}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/billing" className="text-[14px] font-medium text-accent hover:underline">
              Plan and usage
            </Link>
            {plan.plan === "free" ? (
              <Link href="/upgrade" className="text-[14px] font-medium text-accent hover:underline">
                See Pro
              </Link>
            ) : null}
            <Link href="/subscriptions" className="text-[14px] font-medium text-accent hover:underline">
              Subscription policy
            </Link>
          </div>
        </Card>

        {isDemo ? (
          <Card id="account">
            <CardHeader title="Demo" subtitle={`You're exploring ${brand.name} with sample data.`} />
            <DemoControls />
          </Card>
        ) : (
          <Card id="account">
            <CardHeader title="Account" />
            {accountEmail ? <p className="mb-4 text-[15px] text-muted">Signed in as <span className="font-medium text-foreground">{accountEmail}</span></p> : null}
            <form action={signOut}>
              <SubmitButton variant="secondary" pendingText="Signing out…">
                Log out
              </SubmitButton>
            </form>
          </Card>
        )}
      </div>
      </div>
    </>
  );
}
