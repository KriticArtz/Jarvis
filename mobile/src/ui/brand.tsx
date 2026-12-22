import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { BRAND, type Colors } from "./theme";

/** The approved Arovenna emblem, the same vector as the web app (src/components/logo.tsx). */
const EMBLEM_PATHS = [
  "M48.2 5H52.4L89 88H76.4L50.4 22.5L19.6 88H12.6Z",
  "M5.5 91.5H26.5L24.6 87.6H9.2ZM69.5 91.5H95L92.6 87.6H72.2Z",
  "M15.2 86.5C22 70 40.5 58 67 55.4L71.4 65.8C53.5 60.4 34.5 66.8 23.2 88Z",
  "M39.4 62.7L47.4 52L50 54.6L54.6 43.6L64.2 57.5C55 57.8 47 59.6 39.4 62.7ZM54.6 47.6L52 56L54.8 53.4L58.2 57.1Z",
];

export function Emblem({ size = 40, color = BRAND.gold }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {EMBLEM_PATHS.map((d) => (
        <Path key={d} d={d} fill={color} fillRule="evenodd" />
      ))}
    </Svg>
  );
}

/** The app mark: the emblem in gold on a forest tile. */
export function LogoMark({ size = 56 }: { size?: number }) {
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.28 }]}>
      <Emblem size={size * 0.64} />
    </View>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  variant = "primary",
  c,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "ghost";
  c: Colors;
}) {
  const bg = variant === "primary" ? c.accent : variant === "secondary" ? c.surface2 : "transparent";
  const fg = variant === "primary" ? c.onAccent : variant === "secondary" ? c.text : c.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }]}
    >
      <Text style={{ color: fg, fontSize: 16, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

/** A status pill. Only real states are ever shown (never "connected" without a connection). */
export function Pill({ label, tone, c }: { label: string; tone: "neutral" | "success" | "warning" | "gold"; c: Colors }) {
  const color = tone === "success" ? c.success : tone === "warning" ? c.warning : tone === "gold" ? c.gold : c.muted;
  return <Text style={[styles.pill, { color, backgroundColor: c.surface2 }]}>{label}</Text>;
}

const styles = StyleSheet.create({
  tile: { backgroundColor: BRAND.forest, alignItems: "center", justifyContent: "center" },
  button: { minHeight: 50, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 22 },
  pill: { fontSize: 12, fontWeight: "600", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: "hidden" },
});
