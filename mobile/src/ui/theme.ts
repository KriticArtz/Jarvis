import { useColorScheme } from "react-native";

/**
 * Arovenna's tokens for the native screens, matching the web app's
 * (src/app/globals.css): forest green and champagne gold, warm ivory in light
 * mode, deep forest in dark. Keep the two in step.
 */
export const PALETTE = {
  light: {
    bg: "#f5efe2",
    surface: "#fbf7ee",
    surface2: "#ece4d3",
    text: "#15281f",
    muted: "#5b6b60",
    accent: "#1f4d3a",
    onAccent: "#fbf7ee",
    gold: "#9a7638",
    success: "#2f7a4f",
    warning: "#a5650f",
    danger: "#b4382f",
  },
  dark: {
    bg: "#0b1913",
    surface: "#10221a",
    surface2: "#18301f",
    text: "#efe6d2",
    muted: "#a8b4a2",
    accent: "#d6b87a",
    onAccent: "#1a1408",
    gold: "#d6b87a",
    success: "#7fcf9c",
    warning: "#e8c27a",
    danger: "#f2a097",
  },
} as const;

export type Colors = (typeof PALETTE)["light"] | (typeof PALETTE)["dark"];

/** The brand tile is the same in every mode, like the app icon. */
export const BRAND = { forest: "#10261c", gold: "#d6b87a" } as const;

/** Serif for display moments, as on the web (Cormorant there; the platform serif here). */
export const SERIF = { fontFamily: "Georgia" } as const;

export function useColors(): { c: Colors; dark: boolean } {
  const dark = useColorScheme() === "dark";
  return { c: dark ? PALETTE.dark : PALETTE.light, dark };
}
