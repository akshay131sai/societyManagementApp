import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ApiError, api, getApiBaseUrl, saveSessionEmail } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { MeResponse } from "../types";

interface LoginScreenProps {
  onSignedIn: (me: MeResponse) => void;
}

export function LoginScreen({ onSignedIn }: LoginScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [email, setEmail] = useState("akshay131sai@gmail.com");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError("Please enter your email address.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const token = `dev:${cleanEmail}`;
      const me = await api.get<MeResponse>("/auth/me", undefined, token);
      await saveSessionEmail(cleanEmail);
      // Record login session (non-blocking if it fails)
      api.post("/auth/session", {}, token).catch(() => undefined);
      onSignedIn(me);
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.message);
      } else {
        setError(
          `Cannot reach backend (${getApiBaseUrl()}). Make sure the API server and Cloudflare tunnel are running.`,
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <View style={styles.logoBox}>
            <Text style={styles.logoText}>N</Text>
          </View>
          <Text style={styles.brandTitle}>NestFlow</Text>
          <Text style={styles.brandSubtitle}>Society Management · Mobile Admin</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sign in</Text>
          <Text style={styles.cardHint}>
            Use the same email and password configured for the web app.
          </Text>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={theme.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>Email</Text>
          <View style={styles.inputRow}>
            <Ionicons name="mail-outline" size={18} color={theme.textMuted} />
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="admin@society.com"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
            />
          </View>

          <Text style={styles.label}>Password</Text>
          <View style={styles.inputRow}>
            <Ionicons name="lock-closed-outline" size={18} color={theme.textMuted} />
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password (optional in dev mode)"
              placeholderTextColor={theme.textMuted}
              secureTextEntry
            />
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.button,
              loading && styles.buttonDisabled,
              pressed && { opacity: 0.9 },
            ]}
            onPress={() => void handleLogin()}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={theme.primaryForeground} />
            ) : (
              <Text style={styles.buttonText}>Sign In</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    container: {
      flexGrow: 1,
      justifyContent: "center",
      padding: 20,
    },
    brand: {
      alignItems: "center",
      marginBottom: 24,
    },
    logoBox: {
      width: 56,
      height: 56,
      borderRadius: Math.max(10, theme.radius),
      backgroundColor: theme.primary,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 10,
    },
    logoText: {
      fontSize: 28,
      fontWeight: "700",
      color: theme.primaryForeground,
    },
    brandTitle: {
      fontSize: 24,
      fontWeight: "700",
      color: theme.text,
    },
    brandSubtitle: {
      fontSize: 13,
      color: theme.textMuted,
      marginTop: 2,
    },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      padding: 20,
      borderWidth: 1,
      borderColor: theme.border,
    },
    cardTitle: {
      fontSize: 20,
      fontWeight: "700",
      color: theme.text,
    },
    cardHint: {
      fontSize: 13,
      color: theme.textMuted,
      marginTop: 4,
      marginBottom: 16,
    },
    errorBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
      backgroundColor: theme.dangerSubtle,
      borderRadius: Math.max(6, theme.radius - 4),
      padding: 10,
      marginBottom: 12,
    },
    errorText: {
      flex: 1,
      fontSize: 12,
      color: theme.danger,
      lineHeight: 17,
    },
    label: {
      fontSize: 12,
      fontWeight: "600",
      color: theme.text,
      marginBottom: 6,
      marginTop: 8,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.surfaceAlt,
      paddingHorizontal: 12,
      height: 46,
    },
    input: {
      flex: 1,
      fontSize: 14,
      color: theme.text,
    },
    button: {
      backgroundColor: theme.primary,
      borderRadius: Math.max(8, theme.radius - 4),
      height: 46,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 18,
    },
    buttonDisabled: { opacity: 0.7 },
    buttonText: {
      fontSize: 15,
      fontWeight: "600",
      color: theme.primaryForeground,
    },
  });
