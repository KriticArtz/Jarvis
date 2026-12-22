import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, type SourceStatus } from "../api";
import { healthSource } from "../health";
import { connect, disconnect, syncNow, type FlowResult } from "../sync";
import { Button, Pill } from "../ui/brand";
import { SERIF, useColors } from "../ui/theme";

const STATE: Record<SourceStatus["state"], { label: string; tone: "neutral" | "success" | "warning" | "gold" }> = {
  not_connected: { label: "Not connected", tone: "neutral" },
  syncing: { label: "Syncing", tone: "gold" },
  connected: { label: "Connected", tone: "success" },
  needs_attention: { label: "Needs attention", tone: "warning" },
};
const CATEGORIES = ["Steps", "Active energy", "Distance", "Sleep", "Workouts"];

/**
 * Health sync on this phone: connect Apple Health (iOS) or Health Connect
 * (Android), sync now, or disconnect. The status shown is the server's,
 * never assumed.
 */
export function HealthScreen({ onClose }: { onClose: () => void }) {
  const { c } = useColors();
  const source = healthSource();
  const [status, setStatus] = useState<SourceStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<FlowResult | null>(null);

  const refresh = useCallback(async () => {
    if (!source) return setLoaded(true);
    try {
      const { sources } = await api.status();
      setStatus(sources.find((s) => s.provider === source.provider) ?? null);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoaded(true);
    }
  }, [source]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = async (name: string, fn: () => Promise<FlowResult>) => {
    setBusy(name);
    setMsg(null);
    try {
      setMsg(await fn());
    } catch {
      setMsg({ ok: false, message: "Something went wrong. Check your connection and try again." });
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const state = STATE[status?.state ?? "not_connected"];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <Text style={[styles.h1, SERIF, { color: c.text }]}>Health sync</Text>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
          <Text style={{ color: c.gold, fontSize: 16, fontWeight: "600" }}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {!source ? (
          <Text style={[styles.body, { color: c.muted }]}>Health data isn&apos;t available on this device. You can still log sleep, activity and recovery by hand in Health.</Text>
        ) : !loaded ? (
          <ActivityIndicator color={c.gold} />
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: c.surface }]}>
              <View style={styles.row}>
                <Text style={[styles.title, { color: c.text }]}>{source.label}</Text>
                {loadError ? <Pill label="Status unavailable" tone="warning" c={c} /> : <Pill label={state.label} tone={state.tone} c={c} />}
              </View>
              <Text style={[styles.body, { color: c.muted }]}>Bring your activity and sleep into Arovenna, alongside your goals and plans.</Text>
              <View style={styles.chips}>
                {CATEGORIES.map((cat) => (
                  <Text key={cat} style={[styles.chip, { backgroundColor: c.surface2, color: c.text }]}>
                    {cat}
                  </Text>
                ))}
              </View>
              {status?.lastSyncedAt ? <Text style={[styles.small, { color: c.muted }]}>Last synced {new Date(status.lastSyncedAt).toLocaleString()}</Text> : null}
              {!status || status.state === "not_connected" ? (
                <Button label={busy === "connect" ? "Connecting…" : `Connect ${source.label}`} c={c} disabled={!!busy || loadError} onPress={() => run("connect", () => connect(source))} />
              ) : (
                <>
                  {status.state === "needs_attention" ? (
                    <Button label={busy === "connect" ? "Reconnecting…" : "Reconnect"} c={c} disabled={!!busy} onPress={() => run("connect", () => connect(source))} />
                  ) : (
                    <Button label={busy === "sync" ? "Syncing…" : "Sync now"} c={c} disabled={!!busy} onPress={() => run("sync", () => syncNow(source))} />
                  )}
                  <Button label={busy === "disconnect" ? "Disconnecting…" : "Disconnect and delete synced data"} variant="secondary" c={c} disabled={!!busy} onPress={() => run("disconnect", () => disconnect(source))} />
                </>
              )}
            </View>
            {msg ? <Text style={[styles.body, { color: msg.ok ? c.success : c.danger }]}>{msg.message}</Text> : null}
            <Text style={[styles.small, { color: c.muted }]}>
              Read-only. Only daily totals and workout summaries are sent, never heart rate, locations or medical records. {source.manageHint}
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 18, paddingBottom: 8 },
  h1: { fontSize: 30 },
  close: { minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },
  content: { padding: 22, gap: 16 },
  card: { borderRadius: 26, padding: 20, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 19, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { fontSize: 13, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, overflow: "hidden" },
});
