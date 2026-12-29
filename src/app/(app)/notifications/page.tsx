import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Mail, MessageSquare, Sunrise, Sunset } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth";
import { getGoals, getNotificationPreferences } from "@/lib/data/queries";
import { integrationCatalog } from "@/lib/integrations/catalog";
import { serverCapabilities } from "@/lib/integrations/capabilities";
import { loadReminders, remindersOn } from "@/lib/reminders";
import { formatTime12, isoWeekday, localDate } from "@/lib/time";
import { Badge, PageHeader } from "@/components/ui/card";
import { IntegrationList, type LiveState } from "@/components/brand/integration-list";
import { RemindersManager } from "@/components/notifications/reminders";
import { PushSettings } from "@/components/notifications/push-settings";
import { webPushConfig } from "@/lib/env";

export const metadata: Metadata = { title: "Notifications" };

const STATUS: Record<string, { label: string; tone: "neutral" | "success" | "warning" | "danger" }> = {
  sent: { label: "Sent", tone: "success" },
  queued: { label: "Queued", tone: "neutral" },
  failed: { label: "Failed", tone: "danger" },
  skipped: { label: "Skipped", tone: "neutral" },
  test: { label: "Test only", tone: "warning" },
};
const KIND: Record<string, string> = {
  morning_checkin: "Morning check-in",
  evening_checkin: "Evening check-in",
  task_reminder: "Task reminder",
  assistant_reply: "Reply",
  test: "Test message",
  system: "Notice",
  reminder: "Reminder",
  check_in: "Email check-in",
  reply: "Email reply",
};

/**
 * Notifications: the user's own reminders, how Arovenna can reach them (with
 * honest channel states), their check-in schedule, and a history of what was
 * actually sent. Nothing here claims a channel works unless it is set up.
 */
export default async function NotificationsPage() {
  const { supabase, userId, profile, isDemo, isGuest } = await requireOnboardedUser();
  const tz = profile.timezone || "UTC";
  const today = localDate(tz);
  const [reminders, prefs, goals, sms, email, devices] = await Promise.all([
    loadReminders(supabase, userId).catch(() => null),
    getNotificationPreferences(supabase, userId),
    getGoals(supabase, userId, ["active"]),
    supabase.from("notifications").select("id, channel, kind, body, status, created_at, sent_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(15),
    supabase.from("email_outbound").select("id, kind, subject, status, created_at, sent_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
    supabase.from("push_devices").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  const pushDevices = devices.count ?? 0;
  const smsOn = !!prefs?.sms_enabled && !!prefs.sms_consent_at && !prefs.sms_opted_out_at;
  const live: Record<string, LiveState> = { sms: smsOn ? "connected" : null, email: prefs?.email_enabled ? "connected" : null, push: pushDevices > 0 ? "connected" : null };
  const channels = integrationCatalog(serverCapabilities()).filter((i) => i.area === "notifications");
  const todays = reminders ? remindersOn(reminders, isoWeekday(today)) : [];
  const history = [
    ...(sms.data ?? []).map((n) => ({ id: `s-${n.id}`, channel: n.channel === "push" ? "Push" : "Text", Icon: n.channel === "push" ? Bell : MessageSquare, kind: n.kind as string, text: n.body as string, status: n.status as string, at: (n.sent_at ?? n.created_at) as string })),
    ...(email.data ?? []).map((n) => ({ id: `e-${n.id}`, channel: "Email", Icon: Mail, kind: n.kind as string, text: n.subject as string, status: n.status as string, at: (n.sent_at ?? n.created_at) as string })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 15);
  const when = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const anyChannel = smsOn || !!prefs?.email_enabled || pushDevices > 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Notifications" subtitle="Your reminders, how Arovenna reaches you, and what it has sent." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-labelledby="rem-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 id="rem-title" className="type-eyebrow">
              Reminders
            </h2>
            {todays.length ? <Badge tone="accent">{todays.length} today</Badge> : null}
          </div>
          <p className="mb-4 text-[13px] text-muted">They show on Today and here, and arrive as a notification at the time you choose on devices where notifications are on.</p>
          {reminders ? (
            <RemindersManager reminders={reminders} goals={goals.map((g) => ({ id: g.id, title: g.title }))} />
          ) : (
            <p className="text-[14px] text-danger">Your reminders couldn&apos;t be loaded. Please try again shortly.</p>
          )}
        </section>

        <section aria-labelledby="sched-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
          <h2 id="sched-title" className="type-eyebrow mb-4">
            Check-in schedule
          </h2>
          {prefs ? (
            <ul className="flex flex-col gap-3 text-[14px]">
              <li className="flex items-center gap-3">
                <Sunrise className="size-5 text-gold-ink" aria-hidden />
                <span className="flex-1 font-medium">Morning check-in</span>
                <span className="type-num text-muted">{prefs.morning_checkin_enabled ? formatTime12(prefs.morning_checkin_time) : "Off"}</span>
              </li>
              <li className="flex items-center gap-3">
                <Sunset className="size-5 text-gold-ink" aria-hidden />
                <span className="flex-1 font-medium">Evening check-in</span>
                <span className="type-num text-muted">{prefs.evening_checkin_enabled ? formatTime12(prefs.evening_checkin_time) : "Off"}</span>
              </li>
              <li className="text-[13px] text-muted">
                Task reminders {prefs.task_reminders_enabled ? "on" : "off"}
                {prefs.quiet_hours_start && prefs.quiet_hours_end ? ` · quiet from ${formatTime12(prefs.quiet_hours_start)} to ${formatTime12(prefs.quiet_hours_end)}` : ""}
              </li>
            </ul>
          ) : (
            <p className="text-[14px] text-muted">No schedule saved yet.</p>
          )}
          <p className="mt-4 text-[13px] text-muted">
            {anyChannel ? "Check-ins go out by the channels you turned on." : "Check-ins only go out once you turn on notifications, text or email."}{" "}
            <Link href="/settings#sms" className="font-medium text-foreground underline underline-offset-4">
              Change in Settings
            </Link>
          </p>
        </section>
      </div>

      <section id="push" aria-labelledby="push-title" className="scroll-mt-6 rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
        <h2 id="push-title" className="type-eyebrow mb-3">
          Notifications on this device
        </h2>
        <PushSettings
          vapidPublicKey={webPushConfig()?.publicKey ?? null}
          deviceCount={pushDevices}
          blockedReason={isDemo ? "Notifications are off in this shared demo, so nothing goes to real devices. In your own account you can turn them on here." : isGuest ? "Save your climb to an account to get reminders and your daily next step as notifications." : null}
        />
      </section>

      <section aria-labelledby="chan-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
        <h2 id="chan-title" className="type-eyebrow mb-4">
          Channels
        </h2>
        <IntegrationList items={channels} live={live} className="lg:grid-cols-3" />
      </section>

      <section aria-labelledby="hist-title" className="rounded-panel bg-surface-raised p-5 shadow-card sm:p-6">
        <h2 id="hist-title" className="type-eyebrow mb-3">
          Recently sent
        </h2>
        {sms.error || email.error ? (
          <p className="text-[14px] text-danger">Your message history couldn&apos;t be loaded.</p>
        ) : history.length ? (
          <ul className="divide-y divide-hairline">
            {history.map((h) => (
              <li key={h.id} className="flex items-start gap-3 py-3">
                <h.Icon className="mt-0.5 size-4 shrink-0 text-gold-ink" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] text-muted">
                    {KIND[h.kind] ?? h.channel} · {h.channel} · {when(h.at)}
                  </p>
                  <p className="line-clamp-2 text-[14px]">{h.text}</p>
                </div>
                <Badge tone={STATUS[h.status]?.tone ?? "neutral"}>{STATUS[h.status]?.label ?? h.status}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[14px] text-muted">Nothing sent yet. Notifications, texts and emails from Arovenna will be listed here with their delivery status.</p>
        )}
      </section>
    </div>
  );
}
