import { useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { signIn } from "../auth";
import { config } from "../config";
import { Button, LogoMark } from "../ui/brand";
import { SERIF, useColors } from "../ui/theme";

/** Native, branded sign-in with the user's Arovenna account (kept in the Keychain / Keystore). */
export function SignInScreen() {
  const { c } = useColors();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    setError(null);
    try {
      const res = await signIn(email, password);
      if (!res.ok) setError(res.error);
    } catch {
      setError("Arovenna couldn't be reached. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <LogoMark size={76} />
          <Text style={[styles.brand, SERIF, { color: c.text }]}>AROVENNA</Text>
          <Text style={[styles.tagline, SERIF, { color: c.gold }]}>Your Life. In Alignment.</Text>
        </View>
        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <Text style={[styles.title, SERIF, { color: c.text }]}>Welcome back</Text>
          <Text style={[styles.body, { color: c.muted }]}>Sign in with your Arovenna account.</Text>
          <TextInput
            style={[styles.input, { backgroundColor: c.surface2, color: c.text }]}
            placeholder="Email"
            placeholderTextColor={c.muted}
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            accessibilityLabel="Email"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={[styles.input, { backgroundColor: c.surface2, color: c.text }]}
            placeholder="Password"
            placeholderTextColor={c.muted}
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            accessibilityLabel="Password"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => void submit()}
          />
          {error ? (
            <Text accessibilityRole="alert" style={[styles.body, { color: c.danger }]}>
              {error}
            </Text>
          ) : null}
          <Button label={busy ? "Signing in…" : "Sign in"} c={c} disabled={busy} onPress={() => void submit()} />
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`${config.apiUrl}/forgot-password`)} style={styles.link}>
            <Text style={{ color: c.muted, fontSize: 14 }}>Forgot your password?</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`${config.apiUrl}/signup`)} style={styles.link}>
          <Text style={{ color: c.text, fontSize: 15, textAlign: "center" }}>
            New to Arovenna? <Text style={{ color: c.gold, fontWeight: "600" }}>Create an account</Text>
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 22, gap: 20 },
  hero: { alignItems: "center", gap: 10, marginBottom: 8 },
  brand: { fontSize: 26, letterSpacing: 6, marginTop: 14 },
  tagline: { fontSize: 18, fontStyle: "italic" },
  card: { borderRadius: 28, padding: 22, gap: 12 },
  title: { fontSize: 26 },
  body: { fontSize: 15, lineHeight: 21 },
  input: { minHeight: 50, borderRadius: 16, paddingHorizontal: 16, fontSize: 16 },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "center" },
});
