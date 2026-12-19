import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { Text } from "../components/Text";
import { useApp } from "../context/AppContext";
import { tap } from "../lib/haptics";
import type { RootStackParamList } from "../navigation/types";
import { colors, fonts, space } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "Login">;

export function LoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { signIn } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      const result = await signIn({ email, password });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      tap("success");
      // RootNavigator remounts onto Verify or Main from session state.
    } catch (error) {
      const detail = error instanceof Error ? error.message : null;
      setError(detail ? `Could not sign in. ${detail}` : "Could not sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar style="light" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space[5], paddingBottom: insets.bottom + space[6] }]}
        showsVerticalScrollIndicator={false}
      >
        <Pressable accessibilityRole="button" onPress={() => navigation.goBack()} style={styles.back}>
          <Text style={styles.backLabel}>Back</Text>
        </Pressable>
        <Text style={styles.title}>Log in</Text>
        <Text style={styles.lede}>Welcome back, driver. Next step is ID and face verification if this account is new on the phone.</Text>

        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          placeholder="you@email.com"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="password"
          placeholder="Your password"
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label={busy ? "Signing in…" : "Log in"} disabled={busy} onPress={() => void submit()} />

        <Pressable accessibilityRole="button" onPress={() => navigation.navigate("SignUp")} style={styles.switch}>
          <Text style={styles.switchText}>
            New here? <Text style={styles.switchStrong}>Create an account</Text>
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.card,
  },
  content: {
    paddingHorizontal: space[5],
  },
  back: {
    marginBottom: space[5],
    alignSelf: "flex-start",
  },
  backLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    color: colors.inkSoft,
  },
  title: {
    fontFamily: fonts.bodySemi,
    fontSize: 32,
    lineHeight: 38,
    marginBottom: space[2],
  },
  lede: {
    color: colors.mute,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: space[6],
  },
  error: {
    color: colors.clay,
    marginBottom: space[3],
    lineHeight: 20,
  },
  switch: {
    marginTop: space[5],
    alignItems: "center",
  },
  switchText: {
    color: colors.mute,
    fontSize: 15,
  },
  switchStrong: {
    color: colors.ink,
    fontFamily: fonts.bodySemi,
  },
});
