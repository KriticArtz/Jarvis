import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import Constants from "expo-constants";
import { biometrics, lockEnabled, setLockEnabled, type Biometrics } from "../lock";
import { enablePush, disablePush, pushStatus, sendTestPush, type PushResult } from "../push";
import { healthSource } from "../health";
import { api } from "../api";
import { calendarSupported, connectCalendar, disconnectCalendar, syncCalendarNow, type CalendarResult } from "../calendar";
import { Button, Pill } from "../ui/brand";
import { SERIF, useColors } from "../ui/theme";

const PUSH_PILL: Record<PushResult["state"], { label: string; tone: "neutral" | "success" | "warning" }> = {
  on: { label: "On", tone: "success" },
  off: { label: "Off", tone: "neutral" },
  blocked: { label: "Blocked in Settings", tone: "warning" },
  unavailable: { label: "Not available", tone: "neutral" },
};

/**
 * "This phone": the settings that belong to the device rather than the
 * account. Notifications, the Face ID lock and health sync. Every state is
 * read from the phone itself, never assumed.
 */
export function PhoneSettingsScreen({ onClose, onOpenHealth, onPushChanged }: { onClose: () => void; onOpenHealth: () => void; onPushChanged: (r: PushResult) => void }) {
  const { c } = useColors();
  const [push, setPush] = useState<PushResult | null>(null);
  const [bio, setBio] = useState<Biometrics | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const health = healthSource();
  const [cal, setCal] = useState<{ connected: boolean; lastSyncedAt: string | null } | null>(null);
  const [calNote, setCalNote] = useState<CalendarResult | null>(null);

  const load = useCallback(async () => {
    const [p, b, l] = await Promise.all([pushStatus(), biometrics(), lockEnabled()]);
    setPush(p);
    setBio(b);
    setLocked(l);
    if (calendarSupported) setCal(await api.calendarStatus().catch(() => ({ connected: false, lastSyncedAt: null })));
  }, []);

  const runCal = async (name: string, fn: () => Promise<CalendarResult>) => {
    setBusy(name);
    setCalNote(null);
    setCalNote(await fn().catch(() => ({ ok: false as const, message: "Something went wrong. Check your connection and try again." })));
    setCal(await api.calendarStatus().catch(() => cal));
    setBusy(null);
  };

  useEffect(() => {
    void load();
  }, [load]);

  const togglePush = async () => {
    setBusy("push");
    setNote(null);
    const r = push?.state === "on" ? await disablePush() : await enablePush();
    setPush(r);
    onPushChanged(r);
    if (r.message) setNote({ ok: r.state === "on" || r.state === "off", text: r.message });
    setBusy(null);
  };

  const test = async () => {
    setBusy("test");
    setNote({ ok: true, text: await sendTestPush() });
    setBusy(null);
  };

  const toggleLock = async (on: boolean) => {
    setBusy("lock");
    if (await setLockEnabled(on)) setLocked(on);
    setBusy(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <Text style={[styles.h1, SERIF, { color: c.text }]}>This phone</Text>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
          <Text style={{ color: c.gold, fontSize: 16, fontWeight: "600" }}>Done</Text>
        </Pressable>
      </View>
      {!push || !bio ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={c.gold} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <View style={styles.row}>
              <Text style={[styles.title, { color: c.text }]}>Notifications</Text>
              <Pill label={PUSH_PILL[push.state].label} tone={PUSH_PILL[push.state].tone} c={c} />
            </View>
            <Text style={[styles.body, { color: c.muted }]}>
              {push.state === "blocked"
                ? "Notifications are off for Arovenna in your phone's Settings. Turn them on there, then come back."
                : "Your reminders, today's next step, and your morning and evening check-ins. Times and quiet hours follow your settings in Arovenna."}
            </Text>
            {push.state === "on" || push.state === "off" ? (
              <Button label={busy === "push" ? "One moment…" : push.state === "on" ? "Turn off on this phone" : "Turn on notifications"} variant={push.state === "on" ? "secondary" : "primary"} c={c} disabled={!!busy} onPress={() => void togglePush()} />
            ) : null}
            {push.state === "on" ? <Button label={busy === "test" ? "Sending…" : "Send a test"} variant="ghost" c={c} disabled={!!busy} onPress={() => void test()} /> : null}
            {note ? <Text style={[styles.small, { color: note.ok ? c.success : c.danger }]}>{note.text}</Text> : null}
          </View>

          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: c.text }]}>Lock with {bio.label}</Text>
                <Text style={[styles.body, { color: c.muted, marginTop: 6 }]}>
                  {bio.available ? "Ask for it when Arovenna opens, so only you see your plans, health and finances." : "Set up a passcode or biometrics on this phone to use the app lock."}
                </Text>
              </View>
              <Switch
                accessibilityLabel={`Lock with ${bio.label}`}
                value={locked}
                disabled={!bio.available || busy === "lock"}
                onValueChange={(v) => void toggleLock(v)}
                trackColor={{ true: c.accent, false: c.surface2 }}
              />
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <View style={styles.row}>
              <Text style={[styles.title, { color: c.text }]}>{calendarSupported ? "Apple Calendar" : "Calendar"}</Text>
              {calendarSupported && cal ? <Pill label={cal.connected ? "Connected" : "Not connected"} tone={cal.connected ? "success" : "neutral"} c={c} /> : null}
            </View>
            {calendarSupported ? (
              <>
                <Text style={[styles.body, { color: c.muted }]}>Your events from the Calendar app, so plans fit around them. Read-only: Arovenna never changes your calendar.</Text>
                {cal?.lastSyncedAt ? <Text style={[styles.small, { color: c.muted }]}>Last synced {new Date(cal.lastSyncedAt).toLocaleString()}</Text> : null}
                {!cal?.connected ? (
                  <Button label={busy === "cal" ? "Connecting…" : "Connect Apple Calendar"} c={c} disabled={!!busy || !cal} onPress={() => void runCal("cal", connectCalendar)} />
                ) : (
                  <>
                    <Button label={busy === "cal" ? "Syncing…" : "Sync now"} variant="secondary" c={c} disabled={!!busy} onPress={() => void runCal("cal", syncCalendarNow)} />
                    <Button label={busy === "caloff" ? "Disconnecting…" : "Disconnect and delete synced events"} variant="ghost" c={c} disabled={!!busy} onPress={() => void runCal("caloff", disconnectCalendar)} />
                  </>
                )}
                {calNote ? <Text style={[styles.small, { color: calNote.ok ? c.success : c.danger }]}>{calNote.message}</Text> : null}
              </>
            ) : (
              <Text style={[styles.body, { color: c.muted }]}>Connect Google Calendar in Arovenna on the web (Settings → Integrations), and your events show here too.</Text>
            )}
          </View>

          <Pressable accessibilityRole="button" onPress={onOpenHealth} style={({ pressed }) => [styles.card, { backgroundColor: c.surface, opacity: pressed ? 0.85 : 1 }]}>
            <View style={styles.row}>
              <Text style={[styles.title, { color: c.text }]}>Health sync</Text>
              <Text style={{ color: c.gold, fontSize: 22 }}>›</Text>
            </View>
            <Text style={[styles.body, { color: c.muted }]}>{health ? `Steps, activity, sleep and workouts from ${health.label}, read-only.` : "Health data isn't available on this device."}</Text>
          </Pressable>

          <Text style={[styles.small, { color: c.muted, textAlign: "center" }]}>
            Arovenna {Constants.expoConfig?.version ?? ""}
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 18, paddingBottom: 8 },
  h1: { fontSize: 30 },
  close: { minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },
  content: { padding: 22, gap: 16 },
  card: { borderRadius: 26, padding: 20, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { fontSize: 19, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
});
