import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, Modal, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { signOut, supabase } from "./src/auth";
import { configProblem } from "./src/config";
import { syncIfDue } from "./src/sync";
import { AppScreen } from "./src/screens/AppScreen";
import { HealthScreen } from "./src/screens/HealthScreen";
import { SignInScreen } from "./src/screens/SignInScreen";
import { LogoMark } from "./src/ui/brand";
import { useColors } from "./src/ui/theme";

/**
 * Arovenna for iOS and Android: a native shell around the same redesigned
 * app as the desktop. Native: sign-in (session in the Keychain / Keystore),
 * Apple Health / Health Connect sync, back button, outside links. Everything
 * else is the shared app, shown signed in through a one-time web session.
 */
export default function App() {
  const { c, dark } = useColors();
  const problem = configProblem();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [health, setHealth] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Keep health data fresh: sync when the app opens or returns to the foreground (at most every 30 minutes).
  useEffect(() => {
    if (!session) return;
    void syncIfDue();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void syncIfDue();
    });
    return () => sub.remove();
  }, [session]);

  const onSignedOut = useCallback(() => {
    setHealth(false);
    void signOut();
  }, []);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.bg }]}>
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
          <AppScreen key={session.user.id} onSignedOut={onSignedOut} onOpenHealth={() => setHealth(true)} />
          <Modal visible={health} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setHealth(false)}>
            <HealthScreen onClose={() => setHealth(false)} />
          </Modal>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 24, padding: 28 },
});
