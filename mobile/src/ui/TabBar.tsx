import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ShellTab } from "../shell/bridge";
import { NavIcon } from "./icons";
import { useColors } from "./theme";

/**
 * The tab bar, drawn natively: the same four tabs plus More as the web
 * app's phone bar (which the web app hides inside this app), with the same
 * look: a floating rounded bar, gold hairline, the active tab in a soft
 * pill with a gold underline. The web app says which tabs to show (the
 * person can customize them), so phone and web never disagree.
 */
export function TabBar({ tabs, more, onNavigate }: { tabs: ShellTab[]; more: ShellTab[]; onNavigate: (href: string) => void }) {
  const { c, dark } = useColors();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const moreActive = more.some((t) => t.active);
  const go = (href: string) => {
    setOpen(false);
    onNavigate(href);
  };

  return (
    <View style={[styles.wrap, { backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View
        accessibilityRole="tablist"
        style={[styles.bar, { backgroundColor: c.surface, borderColor: dark ? "rgba(214,184,122,0.22)" : "rgba(154,118,56,0.22)", shadowColor: "#000" }]}
      >
        {tabs.map((t) => (
          <Tab key={t.key} tab={t} onPress={() => go(t.href)} />
        ))}
        <Tab tab={{ key: "more", label: "More", href: "", active: moreActive || open }} onPress={() => setOpen(true)} />
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={[styles.grabber, { backgroundColor: c.surface2 }]} />
          <Text style={[styles.sheetTitle, { color: c.text }]}>More</Text>
          <View style={styles.grid}>
            {more.map((t) => (
              <Pressable
                key={t.key}
                accessibilityRole="button"
                accessibilityState={{ selected: t.active }}
                onPress={() => go(t.href)}
                style={({ pressed }) => [
                  styles.tile,
                  { backgroundColor: t.active ? (dark ? "rgba(214,184,122,0.14)" : "rgba(31,77,58,0.10)") : c.surface2, opacity: pressed ? 0.8 : 1 },
                  t.active && { borderWidth: 1, borderColor: "rgba(214,184,122,0.45)" },
                ]}
              >
                <NavIcon name={t.key} color={t.active ? c.accent : c.gold} filled={t.active} size={24} />
                <Text style={[styles.tileLabel, { color: c.text }]}>{t.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Tab({ tab, onPress }: { tab: ShellTab; onPress: () => void }) {
  const { c, dark } = useColors();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: tab.active }}
      onPress={onPress}
      style={({ pressed }) => [styles.tab, { transform: [{ scale: pressed ? 0.92 : 1 }] }]}
    >
      <View style={[styles.glyph, tab.active && { backgroundColor: dark ? "rgba(214,184,122,0.12)" : "rgba(31,77,58,0.10)", borderColor: "rgba(214,184,122,0.30)", borderWidth: 1 }]}>
        <NavIcon name={tab.key} color={tab.active ? c.accent : c.muted} filled={tab.active} />
        {tab.active ? <View style={[styles.underline, { backgroundColor: c.gold }]} /> : null}
      </View>
      <Text numberOfLines={1} style={[styles.label, { color: tab.active ? c.text : c.muted, fontWeight: tab.active ? "600" : "500" }]}>
        {tab.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 6 },
  bar: {
    flexDirection: "row",
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: 6,
    paddingVertical: 6,
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  tab: { flex: 1, height: 58, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 20 },
  glyph: { width: 48, height: 32, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  underline: { position: "absolute", bottom: -5, width: 18, height: 2, borderRadius: 2 },
  label: { fontSize: 10.5 },
  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: 12 },
  sheetTitle: { fontSize: 20, fontWeight: "600", marginBottom: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "48%", flexGrow: 1, minHeight: 88, borderRadius: 18, padding: 16, justifyContent: "space-between" },
  tileLabel: { fontSize: 15, fontWeight: "600" },
});
