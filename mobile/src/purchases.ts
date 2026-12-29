import { Linking, Platform } from "react-native";
import Purchases, { LOG_LEVEL, PACKAGE_TYPE, PURCHASES_ERROR_CODE, type PurchasesError } from "react-native-purchases";

/**
 * Pro inside the store apps (Apple In-App Purchase / Google Play Billing),
 * through RevenueCat. The web pages /upgrade and /billing ask for these
 * through the bridge; the server learns about purchases only from
 * RevenueCat's webhook, so this never reports anything itself. Purchases are
 * attached to the Arovenna account by logging in with the Supabase user id.
 */
const ENTITLEMENT = "pro";
const API_KEY = Platform.OS === "ios" ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
let configured = false;

export function purchasesAvailable(): boolean {
  return Boolean(API_KEY);
}

/** After sign-in: purchases belong to this account. */
export async function identify(userId: string): Promise<void> {
  if (!API_KEY) return;
  try {
    if (!configured) {
      if (__DEV__) void Purchases.setLogLevel(LOG_LEVEL.WARN);
      Purchases.configure({ apiKey: API_KEY, appUserID: userId });
      configured = true;
    } else {
      await Purchases.logIn(userId);
    }
  } catch {
    // Store unavailable: subscribing will say so.
  }
}

export async function forget(): Promise<void> {
  if (!configured) return;
  await Purchases.logOut().catch(() => null);
}

export type PurchaseOutcome = { ok: true } | { ok: false; cancelled: boolean; message: string };

export async function subscribe(interval: "month" | "year"): Promise<PurchaseOutcome> {
  if (!API_KEY || !configured) return { ok: false, cancelled: false, message: "Subscriptions aren't available in this version of the app yet." };
  try {
    const offerings = await Purchases.getOfferings();
    const packages = offerings.current?.availablePackages ?? [];
    const want = interval === "month" ? { type: PACKAGE_TYPE.MONTHLY, word: "monthly" } : { type: PACKAGE_TYPE.ANNUAL, word: "yearly" };
    const pkg = packages.find((p) => p.packageType === want.type) ?? packages.find((p) => p.product.identifier.toLowerCase().includes(want.word));
    if (!pkg) return { ok: false, cancelled: false, message: "That plan isn't available in your store right now." };
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    if (customerInfo.entitlements.active[ENTITLEMENT]) return { ok: true };
    return { ok: false, cancelled: false, message: "The purchase went through but Pro isn't active yet. Restore purchases or try again shortly." };
  } catch (err) {
    const e = err as PurchasesError & { userCancelled?: boolean };
    if (e.userCancelled || e.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return { ok: false, cancelled: true, message: "" };
    if (e.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return { ok: false, cancelled: false, message: "Your payment is pending. Pro turns on as soon as the store confirms it." };
    return { ok: false, cancelled: false, message: "The purchase couldn't be completed. You haven't been charged." };
  }
}

/** The store's own subscription settings (cancel, change plan). */
export async function manageSubscription(): Promise<void> {
  if (Platform.OS === "ios" && configured) {
    try {
      await Purchases.showManageSubscriptions();
      return;
    } catch {
      // Fall through to the store link.
    }
  }
  const url = configured ? (await Purchases.getCustomerInfo().catch(() => null))?.managementURL : null;
  await Linking.openURL(url ?? (Platform.OS === "ios" ? "https://apps.apple.com/account/subscriptions" : "https://play.google.com/store/account/subscriptions?package=com.arovenna.app"));
}
