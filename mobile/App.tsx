import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Modal, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import type { Session } from "@supabase/supabase-js";
import { signOut, supabase } from "./src/auth";
import { configProblem } from "./src/config";
import { syncIfDue } from "./src/sync";
import { forgetCalendar, syncCalendarIfDue } from "./src/calendar";
import { forgetPushDevice, pathFromResponse, refreshPushRegistration, type PushResult } from "./src/push";
import { clearLock, lockEnabled, RELOCK_AFTER_MS } from "./src/lock";
import { forget as forgetPurchases, identify as identifyPurchases } from "./src/purchases";
import { AppScreen } from "./src/screens/AppScreen";
import { HealthScreen } from "./src/screens/HealthScreen";
import { LockScreen, PrivacyCover } from "./src/screens/LockScreen";
import { PhoneSettingsScreen } from "./src/screens/PhoneSettingsScreen";
import { SignInScreen } from "./src/screens/SignInScreen";
import { LogoMark } from "./src/ui/brand";
import { useColors } from "./src/ui/theme";

/**
 * Arovenna for iOS and Android: a native shell around the same redesigned
 * app as the desktop. Native: sign-in (session in the Keychain / Keystore),
 * tab bar, push notifications, Face ID lock, share sheet, offline screen,
 * Apple Health / Health Connect sync, back button, outside links. Everything
 * else is the shared app, shown signed in through a one-time web session.
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

function Shell() {
  const { c, dark } = useColors();
  const problem = configProblem();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<"health" | "settings" | null>(null);
  const [locked, setLocked] = useState(false);
  const [covered, setCovered] = useState(false);
  const [openPath, setOpenPath] = useState<{ path: string; n: number } | null>(null);
  const [pushUpdate, setPushUpdate] = useState<PushResult | null>(null);
  const backgroundedAt = useRef<number | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session && (await lockEnabled())) setLocked(true);
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Keep health data fresh and push registration current: on open and on return to the foreground.
  useEffect(() => {
    if (!session) return;
    void syncIfDue();
    void syncCalendarIfDue();
    void refreshPushRegistration();
    void identifyPurchases(session.user.id);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        void syncIfDue();
        void syncCalendarIfDue();
      }
    });
    return () => sub.remove();
  }, [session]);

  // App lock: cover the app in the app switcher, and lock again after a minute away.
  useEffect(() => {
    if (!session) return;
    const sub = AppState.addEventListener("change", async (s) => {
      const on = await lockEnabled();
      if (!on) return setCovered(false);
      if (s === "active") {
        setCovered(false);
        if (backgroundedAt.current && Date.now() - backgroundedAt.current > RELOCK_AFTER_MS) setLocked(true);
        backgroundedAt.current = null;
      } else {
        setCovered(true);
        if (s === "background" && backgroundedAt.current == null) backgroundedAt.current = Date.now();
      }
    });
    return () => sub.remove();
  }, [session]);

  // A tapped notification opens its page (also when it launched the app).
  useEffect(() => {
    let n = 0;
    const open = (r: Notifications.NotificationResponse | null) => {
      const path = pathFromResponse(r);
      if (path) setOpenPath({ path, n: ++n });
    };
    void Notifications.getLastNotificationResponseAsync().then(open);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);

  const onSignedOut = useCallback(() => {
    setSheet(null);
    setLocked(false);
    void (async () => {
      await forgetPushDevice();
      await forgetPurchases();
      await forgetCalendar();
      await clearLock();
      await signOut();
    })();
  }, []);

  const onPushChanged = useCallback((r: PushResult) => setPushUpdate(r), []);

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style={dark ? "light" : "dark"} />
      {problem ? (
        <View style={styles.center}>
          <LogoMark size={64} />
          <Text style={{ color: c.danger, fontSize: 15, textAlign: "center" }}>{problem}</Text>
        </View>
      ) : !ready ? (
        <View style={styles.center}>
          <LogoMark size={72} />
          <ActivityIndicator color={c.gold} />
        </View>
      ) : !session ? (
        <SignInScreen />
      ) : (
        <>
          <AppScreen
            key={session.user.id}
            onSignedOut={onSignedOut}
            onOpenHealth={() => setSheet("health")}
            onOpenSettings={() => setSheet("settings")}
            openPath={openPath}
            pushUpdate={pushUpdate}
          />
          <Modal visible={sheet !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSheet(null)}>
            {sheet === "health" ? (
              <HealthScreen onClose={() => setSheet(null)} />
            ) : (
              <PhoneSettingsScreen onClose={() => setSheet(null)} onOpenHealth={() => setSheet("health")} onPushChanged={onPushChanged} />
            )}
          </Modal>
          {locked ? <LockScreen onUnlocked={() => setLocked(false)} onSignOut={onSignedOut} /> : covered ? <PrivacyCover /> : null}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 24, padding: 28 },
});
