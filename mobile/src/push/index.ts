import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { api, ApiError } from "../api";
import type { PushState } from "../shell/bridge";

/**
 * Push notifications on this phone: reminders, today's next step and
 * check-ins, sent by the Arovenna server through Expo's free push service.
 * Turning them on asks the system for permission, then registers this
 * phone's push token with the user's account. Nothing is sent before the
 * user turns them on, and signing out removes the phone.
 */
const TOKEN_KEY = "arovenna.push.token";
const CHANNEL_ID = "reminders";

export interface PushResult {
  state: PushState;
  message?: string;
}

// Show notifications that arrive while the app is open, too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

async function ensureChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: "Reminders and check-ins",
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: "#d6b87a",
  });
}

/** The real state on this phone right now. */
export async function pushStatus(): Promise<PushResult> {
  if (!Device.isDevice) return { state: "unavailable", message: "Notifications need a real phone." };
  const perm = await Notifications.getPermissionsAsync();
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (perm.status === "denied" && !perm.canAskAgain) return { state: "blocked" };
  return { state: token && perm.granted ? "on" : "off" };
}

export async function enablePush(): Promise<PushResult> {
  if (!Device.isDevice) return { state: "unavailable", message: "Notifications need a real phone." };
  const id = projectId();
  if (!id) return { state: "unavailable", message: "This build of the app isn't set up for notifications yet." };
  await ensureChannel();
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return { state: perm.canAskAgain ? "off" : "blocked" };
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    await api.registerPush(token, Platform.OS === "ios" ? "ios" : "android", Device.modelName ?? undefined);
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    return { state: "on", message: "Notifications are on for this phone." };
  } catch (err) {
    const signedOut = err instanceof ApiError && err.status === 401;
    return { state: "off", message: signedOut ? "Please sign in again." : "Couldn't turn on notifications. Check your connection and try again." };
  }
}

export async function disablePush(): Promise<PushResult> {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (token) await api.unregisterPush(token).catch(() => null);
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  return { state: "off", message: "Notifications are off for this phone." };
}

/** Before signing out: stop this phone getting the account's notifications. */
export async function forgetPushDevice(): Promise<void> {
  await disablePush().catch(() => null);
}

/** On launch: push tokens can change; re-register quietly if push is on. */
export async function refreshPushRegistration(): Promise<void> {
  const saved = await SecureStore.getItemAsync(TOKEN_KEY);
  const id = projectId();
  if (!saved || !id || !Device.isDevice) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    if (token !== saved) await api.unregisterPush(saved).catch(() => null);
    await api.registerPush(token, Platform.OS === "ios" ? "ios" : "android", Device.modelName ?? undefined);
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {
    // Offline or signed out: try again next launch.
  }
}

/** The app page a tapped notification should open, if any. */
export function pathFromResponse(response: Notifications.NotificationResponse | null): string | null {
  const path = (response?.notification.request.content.data as { path?: unknown } | undefined)?.path;
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") ? path : null;
}

export async function sendTestPush(): Promise<string> {
  try {
    await api.testPush();
    return "Sent. It should arrive in a few seconds.";
  } catch (err) {
    return err instanceof ApiError ? err.message : "The test couldn't be sent.";
  }
}
