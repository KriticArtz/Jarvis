import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Linking, Platform, StyleSheet, Text, View } from "react-native";
import type { ComponentType, Ref } from "react";
import { WebView, type WebViewNavigation, type WebViewProps } from "react-native-webview";
import { api } from "../api";
import { config } from "../config";
import { Button, LogoMark } from "../ui/brand";
import { SERIF, useColors } from "../ui/theme";
import { routeFor, SHELL_USER_AGENT } from "../shell/routes";

// react-native-webview's class typings resolve to `never` props under React 19 types; this restores them.
const ShellWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

/**
 * The redesigned Arovenna app, shown full-screen in a web view, so the phone
 * runs exactly the same product as the desktop. The native layer adds what a
 * browser can't: the account's secure sign-in, Apple Health / Health Connect
 * sync, the Android back button, and opening outside links in the browser.
 */
export function AppScreen({ onSignedOut, onOpenHealth }: { onSignedOut: () => void; onOpenHealth: () => void }) {
  const { c } = useColors();
  const web = useRef<WebView>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const canGoBack = useRef(false);
  const handoffs = useRef(0);
  const origin = new URL(config.apiUrl).origin;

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

  useEffect(() => {
    void startSession();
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
    [origin, onOpenHealth, onSignedOut, startSession],
  );

  const onNav = (nav: WebViewNavigation) => {
    canGoBack.current = nav.canGoBack;
    // Client-side navigations (history API) don't pass through onShouldStartLoadWithRequest.
    if (!nav.loading) handle(nav.url);
  };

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
          onLoadEnd={() => setLoading(false)}
          onError={() => setError("The page didn't load. Check your connection and try again.")}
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
