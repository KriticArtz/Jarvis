import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Arovenna iOS/Android app: a native shell (sign-in, tab bar, notifications,
 * Face ID lock, share sheet, health sync, offline screen) around the same
 * redesigned app as the desktop, shown in a web view. Health access is
 * READ-ONLY and limited to the five data types Arovenna uses (steps, active
 * energy, distance, sleep, workouts).
 *
 * The store identifiers are permanent once the app is published: iOS bundle
 * id and Android package are both com.arovenna.app.
 */
const APP_ID = "com.arovenna.app";
/** Bump with every store upload (EAS can do it automatically: see eas.json). */
const BUILD = 1;
/** From `eas init` (expo.dev project); push tokens need it. */
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID;
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Arovenna",
  slug: "arovenna",
  scheme: "arovenna",
  version: "1.0.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  // The approved emblem on brand forest (generated from src/app/(app)/icon.svg).
  icon: "./assets/icon.png",
  backgroundColor: "#0b1913",
  ios: {
    bundleIdentifier: APP_ID,
    buildNumber: String(BUILD),
    supportsTablet: false,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#10261c" },
    package: APP_ID,
    versionCode: BUILD,
    // Health Connect: read-only, exactly the five types Arovenna uses.
    permissions: [
      "android.permission.health.READ_STEPS",
      "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
      "android.permission.health.READ_DISTANCE",
      "android.permission.health.READ_SLEEP",
      "android.permission.health.READ_EXERCISE",
    ],
    // Expo/React Native add these by default; Arovenna doesn't use them (least privilege for a health app).
    blockedPermissions: [
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.VIBRATE",
      // Calendars on Android come through Google Calendar on the web, not the device.
      "android.permission.READ_CALENDAR",
      "android.permission.WRITE_CALENDAR",
    ],
  },
  plugins: [
    [
      "@kingstinct/react-native-healthkit",
      {
        NSHealthShareUsageDescription:
          "Arovenna reads your steps, active energy, distance, sleep and workouts to understand your activity and help you plan around it. You choose what to share.",
        // Read-only: Arovenna never writes to Apple Health.
        NSHealthUpdateUsageDescription: false,
        background: false,
      },
    ],
    "react-native-health-connect",
    // Health Connect needs Android 8+ (API 26).
    ["expo-build-properties", { android: { minSdkVersion: 26, compileSdkVersion: 36, targetSdkVersion: 36 } }],
    "expo-secure-store",
    [
      "expo-notifications",
      {
        // Android status-bar icon: white on transparent (Android tints it).
        icon: "./assets/notification-icon.png",
        color: "#10261c",
        // APNs environment: development builds use the sandbox.
        mode: process.env.EAS_BUILD_PROFILE === "development" ? "development" : "production",
      },
    ],
    [
      "expo-calendar",
      {
        // Read-only: Arovenna shows Apple Calendar events and never changes them.
        calendarPermission: "Arovenna reads your calendar so your plans fit around your events. It never changes your calendar.",
        // Reminders aren't used: no permission string.
        remindersPermission: false,
      },
    ],
    [
      "expo-local-authentication",
      { faceIDPermission: "Arovenna uses Face ID to lock the app, so only you can open your plans, health and finances." },
    ],
  ],
  extra: EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {},
});
