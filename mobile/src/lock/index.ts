import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Optional app lock with Face ID / Touch ID (iOS) or the phone's biometrics
 * (Android), with the device passcode as fallback. Off by default; turned on
 * in This phone. The choice is stored on the device only.
 */
const LOCK_KEY = "arovenna.lock";
/** Lock again after the app has been in the background this long. */
export const RELOCK_AFTER_MS = 60_000;

export interface Biometrics {
  available: boolean;
  /** "Face ID", "Touch ID", "Fingerprint", "Face unlock" or "Screen lock". */
  label: string;
}

export async function biometrics(): Promise<Biometrics> {
  const [hardware, enrolled, types] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
    LocalAuthentication.supportedAuthenticationTypesAsync(),
  ]);
  const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  const finger = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
  const label = Platform.OS === "ios" ? (face ? "Face ID" : finger ? "Touch ID" : "Passcode") : face ? "Face unlock" : finger ? "Fingerprint" : "Screen lock";
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  // Without biometrics, the device passcode still works as long as one is set.
  return { available: (hardware && enrolled) || level !== LocalAuthentication.SecurityLevel.NONE, label };
}

export async function lockEnabled(): Promise<boolean> {
  return (await SecureStore.getItemAsync(LOCK_KEY)) === "1";
}

export async function unlock(reason = "Unlock Arovenna"): Promise<boolean> {
  const res = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: "Cancel", disableDeviceFallback: false });
  return res.success;
}

/** Turning the lock on (or off) is confirmed with the same check first. */
export async function setLockEnabled(on: boolean): Promise<boolean> {
  const ok = await unlock(on ? "Turn on the app lock" : "Turn off the app lock");
  if (!ok) return false;
  if (on) await SecureStore.setItemAsync(LOCK_KEY, "1");
  else await SecureStore.deleteItemAsync(LOCK_KEY);
  return true;
}

export async function clearLock(): Promise<void> {
  await SecureStore.deleteItemAsync(LOCK_KEY);
}
