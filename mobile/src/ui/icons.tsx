import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";

/*
 * The web app's navigation icons (src/components/brand/icons.tsx), drawn the
 * same way: 24px grid, 1.6 stroke, rounded joins; `filled` is the selected
 * state (same outline, soft fill). Keep the two sets in step.
 */
export type NavIconKey = "today" | "plan" | "advisor" | "health" | "finances" | "progress" | "notifications" | "settings" | "more";

export function NavIcon({ name, color, filled = false, size = 22 }: { name: string; color: string; filled?: boolean; size?: number }) {
  const f = filled ? { fill: color, fillOpacity: 0.18 } : { fill: "none" };
  const common = { stroke: color, strokeWidth: filled ? 1.8 : 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {(() => {
        switch (name) {
          case "today":
            return (
              <>
                <Path d="M4 10.6 12 4l8 6.6V19a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 19z" {...common} {...f} />
                <Path d="M9.5 20.2v-5.4h5v5.4" {...common} />
              </>
            );
          case "plan":
            return (
              <>
                <Rect x="3.6" y="5" width="16.8" height="15.2" rx="2.4" {...common} {...f} />
                <Path d="M3.6 9.6h16.8M8.2 3v3.6M15.8 3v3.6" {...common} />
                <Path d="M8 13.6h2.4M13.6 13.6H16M8 16.8h2.4" {...common} />
              </>
            );
          case "advisor":
            return (
              <>
                <Path d="M12 2.8c.6 4.6 2.9 7 8.2 8.2v.1c-5.3 1.2-7.6 3.6-8.2 8.2h-.1c-.6-4.6-2.9-7-8.1-8.2V11c5.2-1.2 7.5-3.6 8.1-8.2z" {...common} {...f} />
                <Path d="M18.6 2.8v3M17.1 4.3h3" {...common} />
              </>
            );
          case "health":
            return (
              <>
                <Path d="M12 20s-7.8-4.6-7.8-10.2A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.8 2.6C19.8 15.4 12 20 12 20z" {...common} {...f} />
                <Path d="M6.2 12.4h3l1.4-2.4 2.2 4.4 1.4-2h3.6" {...common} />
              </>
            );
          case "finances":
            return (
              <>
                <Ellipse cx="12" cy="6" rx="7" ry="2.6" {...common} {...f} />
                <Path d="M5 6v4.4c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6" {...common} />
                <Path d="M5 10.4v4.4c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-4.4" {...common} />
                <Path d="M5 14.8v3c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-3" {...common} />
              </>
            );
          case "progress":
            return (
              <>
                <Rect x="4" y="12.4" width="3.6" height="7.6" rx="1" {...common} {...f} />
                <Rect x="10.2" y="8" width="3.6" height="12" rx="1" {...common} {...f} />
                <Rect x="16.4" y="3.6" width="3.6" height="16.4" rx="1" {...common} {...f} />
              </>
            );
          case "notifications":
            return (
              <>
                <Path d="M6.2 16.4V11a5.8 5.8 0 0 1 11.6 0v5.4l1.5 2H4.7Z" {...common} {...f} />
                <Path d="M10 20.6a2.2 2.2 0 0 0 4 0" {...common} />
              </>
            );
          case "settings":
            return (
              <>
                <Circle cx="12" cy="8.4" r="3.8" {...common} {...f} />
                <Path d="M4.6 20.2c.9-3.6 3.9-5.6 7.4-5.6s6.5 2 7.4 5.6" {...common} />
              </>
            );
          default:
            return (
              <>
                <Rect x="3.8" y="3.8" width="6.8" height="6.8" rx="2" {...common} {...f} />
                <Rect x="13.4" y="3.8" width="6.8" height="6.8" rx="2" {...common} />
                <Rect x="3.8" y="13.4" width="6.8" height="6.8" rx="2" {...common} />
                <Rect x="13.4" y="13.4" width="6.8" height="6.8" rx="2" {...common} {...f} />
              </>
            );
        }
      })()}
    </Svg>
  );
}
