import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { biometrics, unlock } from "../lock";
import { Button, LogoMark } from "../ui/brand";
import { SERIF, useColors } from "../ui/theme";

/** Shown over the app while it is locked. Asks for Face ID (or the phone's own lock) straight away. */
export function LockScreen({ onUnlocked, onSignOut }: { onUnlocked: () => void; onSignOut: () => void }) {
  const { c } = useColors();
  const [label, setLabel] = useState("Face ID");
  const [failed, setFailed] = useState(false);

  const attempt = useCallback(async () => {
    setFailed(false);
    if (await unlock()) onUnlocked();
    else setFailed(true);
  }, [onUnlocked]);

  useEffect(() => {
    void biometrics().then((b) => setLabel(b.label));
    void attempt();
  }, [attempt]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.bg }]}>
      <LogoMark size={72} />
      <Text style={[styles.title, SERIF, { color: c.text }]}>Arovenna is locked</Text>
      {failed ? <Text style={[styles.body, { color: c.muted }]}>Try again to open your plans.</Text> : null}
      <View style={styles.actions}>
        <Button label={`Unlock with ${label}`} c={c} onPress={() => void attempt()} />
        <Button label="Sign out" variant="ghost" c={c} onPress={onSignOut} />
      </View>
    </View>
  );
}

/** Covers the app in the app switcher while the lock is on. */
export function PrivacyCover() {
  const { c } = useColors();
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.bg }]} pointerEvents="none">
      <LogoMark size={72} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center", padding: 28, gap: 14, zIndex: 50 },
  title: { fontSize: 28, marginTop: 10 },
  body: { fontSize: 15, textAlign: "center" },
  actions: { marginTop: 14, gap: 8, alignSelf: "stretch" },
});
