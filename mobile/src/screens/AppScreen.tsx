import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Linking, Platform, Share, StyleSheet, Text, View } from "react-native";
import type { ComponentType, Ref } from "react";
import { WebView, type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from "react-native-webview";
import NetInfo from "@react-native-community/netinfo";
import { api } from "../api";
import { config } from "../config";
import { enablePush, disablePush, pushStatus, sendTestPush, type PushResult } from "../push";
import { manageSubscription, subscribe } from "../purchases";
import { Button, LogoMark } from "../ui/brand";
import { TabBar } from "../ui/TabBar";
import { SERIF, useColors } from "../ui/theme";
import { isAppPath, routeFor, SHELL_USER_AGENT } from "../shell/routes";
import { injectToWeb, isAppHref, parseFromWeb, type ShellTab, type ToWeb } from "../shell/bridge";

// react-native-webview's class typings resolve to `never` props under React 19 types; this restores them.
const ShellWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

/**
 * The redesigned Arovenna app, shown full-screen in a web view, so the phone
 * runs exactly the same product as the desktop. The native layer adds what a
 * browser can't: the account's secure sign-in, a native tab bar, push
 * notifications, the share sheet, Apple Health / Health Connect sync, an
 * offline screen, the Android back button, and opening outside links in the
 * browser.
 */
export function AppScreen({
  onSignedOut,
  onOpenHealth,
  onOpenSettings,
  openPath,
  pushUpdate,
}: {
  onSignedOut: () => void;
  onOpenHealth: () => void;
  onOpenSettings: () => void;
  /** A page to open (e.g. from a tapped notification); `n` makes repeats distinct. */
  openPath: { path: string; n: number } | null;
  /** Push was turned on or off natively: tell the page. */
  pushUpdate: PushResult | null;
}) {
  const { c } = useColors();
  const web = useRef<WebView>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [nav, setNav] = useState<{ tabs: ShellTab[]; more: ShellTab[] } | null>(null);
  const [onAppPage, setOnAppPage] = useState(false);
  const canGoBack = useRef(false);
  const handoffs = useRef(0);
  const loadedOnce = useRef(false);
  const origin = new URL(config.apiUrl).origin;

  const send = useCallback((m: ToWeb) => web.current?.injectJavaScript(injectToWeb(m)), []);

  const startSession = useCallback(async (next = "/dashboard") => {
    setError(null);
    setLoading(true);
    handoffs.current += 1;
    try {
      const { path } = await api.webSession(next);
      setUri(`${config.apiUrl}${path}`);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 401) return onSignedOut();
      setError("Arovenna couldn't be reached. Check your connection and try again.");
      setLoading(false);
    }
  }, [onSignedOut]);

  // A tapped notification opens its page: in place when the app is showing, or as the first page.
  const initialPath = useRef(openPath?.path ?? "/dashboard");
  useEffect(() => {
    void startSession(initialPath.current);
  }, [startSession]);
  useEffect(() => {
    if (!openPath || !loadedOnce.current) return;
    if (onAppPage) send({ type: "navigate", href: openPath.path });
    else void startSession(openPath.path);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openPath]);

  useEffect(() => {
    if (pushUpdate) send({ type: "push:status", state: pushUpdate.state, message: pushUpdate.message });
  }, [pushUpdate, send]);

  // Offline: a calm native screen instead of a browser error, and back by itself when the connection returns.
  useEffect(() => {
    return NetInfo.addEventListener((s) => {
      const down = s.isConnected === false;
      setOffline((was) => {
        if (was && !down) {
          if (loadedOnce.current) web.current?.reload();
          else void startSession(initialPath.current);
        }
        return down;
      });
    });
  }, [startSession]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack.current) {
        web.current?.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const handle = useCallback(
    (url: string): boolean => {
      const r = routeFor(url, origin);
      switch (r.kind) {
        case "health":
          onOpenHealth();
          return false;
        case "settings":
          onOpenSettings();
          return false;
        case "external":
          void Linking.openURL(r.url);
          return false;
        case "signed_out":
          onSignedOut();
          return false;
        case "session_lost":
          // The web session ended while the phone is still signed in: hand over once more, then give up.
          if (handoffs.current < 3) void startSession();
          else onSignedOut();
          return false;
        default:
          return true;
      }
    },
    [origin, onOpenHealth, onOpenSettings, onSignedOut, startSession],
  );

  const onNav = (n: WebViewNavigation) => {
    canGoBack.current = n.canGoBack;
    setOnAppPage(isAppPath(n.url, origin));
    // Client-side navigations (history API) don't pass through onShouldStartLoadWithRequest.
    if (!n.loading) handle(n.url);
  };

  const onMessage = async (e: WebViewMessageEvent) => {
    // Only the Arovenna site may talk to the app.
    if (!e.nativeEvent.url || !e.nativeEvent.url.startsWith(`${origin}/`)) return;
    const m = parseFromWeb(e.nativeEvent.data);
    if (!m) return;
    switch (m.type) {
      case "nav":
        setNav({ tabs: m.tabs, more: m.more });
        return;
      case "share":
        await Share.share(Platform.OS === "ios" ? { message: m.text, url: m.url, title: m.title } : { message: m.url ? `${m.text} ${m.url}` : m.text, title: m.title }).catch(() => null);
        return;
      case "push:get": {
        const r = await pushStatus();
        send({ type: "push:status", state: r.state, message: undefined });
        return;
      }
      case "push:enable":
      case "push:disable": {
        const r = m.type === "push:enable" ? await enablePush() : await disablePush();
        send({ type: "push:status", state: r.state, message: r.message });
        return;
      }
      case "arovenna:subscribe": {
        const r = await subscribe(m.interval);
        if (r.ok) send({ type: "navigate", href: "/billing" });
        else if (!r.cancelled) Alert.alert("Arovenna Pro", r.message);
        return;
      }
      case "arovenna:manage-subscription":
        await manageSubscription();
        return;
      case "push:test": {
        const message = await sendTestPush();
        const r = await pushStatus();
        send({ type: "push:status", state: r.state, message });
        return;
      }
    }
  };

  const navigate = (href: string) => {
    if (!isAppHref(href)) return;
    setNav((n) => (n ? { tabs: n.tabs.map((t) => ({ ...t, active: t.href === href })), more: n.more.map((t) => ({ ...t, active: t.href === href })) } : n));
    send({ type: "navigate", href });
  };

  if (offline) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]} accessibilityLiveRegion="polite">
        <LogoMark size={64} />
        <Text style={[styles.title, SERIF, { color: c.text }]}>You&apos;re offline</Text>
        <Text style={[styles.body, { color: c.muted }]}>Arovenna will pick up where you left off as soon as you&apos;re back online.</Text>
        <View style={styles.actions}>
          <Button label="Try again" c={c} onPress={() => void NetInfo.refresh()} />
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <LogoMark size={64} />
        <Text style={[styles.title, SERIF, { color: c.text }]}>Not connected</Text>
        <Text style={[styles.body, { color: c.muted }]}>{error}</Text>
        <View style={styles.actions}>
          <Button label="Try again" c={c} onPress={() => void startSession()} />
          <Button label="Health sync" variant="ghost" c={c} onPress={onOpenHealth} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {uri ? (
        <ShellWebView
          ref={web}
          source={{ uri }}
          applicationNameForUserAgent={SHELL_USER_AGENT}
          originWhitelist={[origin]}
          onShouldStartLoadWithRequest={(req) => handle(req.url)}
          onNavigationStateChange={onNav}
          onLoadEnd={() => {
            loadedOnce.current = true;
            setLoading(false);
          }}
          onMessage={(e) => void onMessage(e)}
          onError={() => setError("The page didn't load. Check your connection and try again.")}
          onContentProcessDidTerminate={() => web.current?.reload()}
          onRenderProcessGone={() => web.current?.reload()}
          onHttpError={(e) => {
            if (e.nativeEvent.statusCode >= 500) setError("Arovenna is having trouble right now. Please try again shortly.");
          }}
          pullToRefreshEnabled
          allowsBackForwardNavigationGestures
          setSupportMultipleWindows={false}
          javaScriptCanOpenWindowsAutomatically={false}
          allowFileAccess={false}
          sharedCookiesEnabled={false}
          contentInsetAdjustmentBehavior="never"
          style={{ backgroundColor: c.bg }}
        />
      ) : null}
      {nav && onAppPage && !loading ? <TabBar tabs={nav.tabs} more={nav.more} onNavigate={navigate} /> : null}
      {loading ? (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.bg }]} accessibilityLabel="Loading Arovenna">
          <LogoMark size={72} />
          <ActivityIndicator style={{ marginTop: 28 }} color={c.gold} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 12 },
  title: { fontSize: 28, marginTop: 16 },
  body: { fontSize: 15, lineHeight: 21, textAlign: "center", maxWidth: 320 },
  actions: { marginTop: 12, gap: 8, alignSelf: "stretch" },
});
