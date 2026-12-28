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
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Ellipse, Path } from "react-native-svg";

import { toastInfo } from "../services/toast";
import { ApiError, api, getApiBaseUrl, saveSessionEmail } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { MeResponse } from "../types";

interface LoginScreenProps {
  onSignedIn: (me: MeResponse) => void;
}

const CORAL = "#FB7E7E";
const CORAL_BUTTON = "#FA8585";
const CORAL_LINE = "#F3B4B4";
const DARK_TEXT = "#2B2B2B";

/** Decorative contour clusters inside the coral header. */
const TOPO_CLUSTERS = [
  { cx: 58, cy: 46, count: 6, dx: 7, dy: 8, rx: 24, ry: 14, drx: 24, dry: 14, rot: -26 },
  { cx: 330, cy: 58, count: 6, dx: -6, dy: 9, rx: 18, ry: 12, drx: 22, dry: 15, rot: 22 },
  { cx: 205, cy: 150, count: 6, dx: 4, dy: -6, rx: 20, ry: 12, drx: 26, dry: 14, rot: 12 },
  { cx: 24, cy: 205, count: 5, dx: 10, dy: 8, rx: 26, ry: 16, drx: 28, dry: 16, rot: -12 },
  { cx: 388, cy: 228, count: 5, dx: -9, dy: -7, rx: 22, ry: 15, drx: 26, dry: 17, rot: 30 },
  { cx: 128, cy: 278, count: 5, dx: 12, dy: -5, rx: 14, ry: 9, drx: 29, dry: 14, rot: -8 },
];

export function LoginScreen({ onSignedIn }: LoginScreenProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Taller on large phones, but never so tall that the form gets pushed off
  // screen on compact devices.
  const headerHeight = Math.max(250, Math.min(height * 0.36, 320)) + insets.top;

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
      await saveSessionEmail(cleanEmail, rememberMe);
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
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(24, insets.bottom + 16) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Coral header with contour pattern and white wave */}
          <View style={[styles.header, { height: headerHeight }]}>
            <Svg
              style={StyleSheet.absoluteFill}
              width="100%"
              height="100%"
              viewBox="0 0 400 360"
              preserveAspectRatio="xMidYMid slice"
            >
              {TOPO_CLUSTERS.map((cluster, ci) =>
                Array.from({ length: cluster.count }).map((_, i) => {
                  const cx = cluster.cx + i * cluster.dx;
                  const cy = cluster.cy + i * cluster.dy;
                  const rx = cluster.rx + i * cluster.drx;
                  const ry = cluster.ry + i * cluster.dry;
                  return (
                    <Ellipse
                      key={`${ci}-${i}`}
                      cx={cx}
                      cy={cy}
                      rx={rx}
                      ry={ry}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeOpacity={0.22}
                      strokeWidth={1.1}
                      transform={`rotate(${cluster.rot} ${cx} ${cy})`}
                    />
                  );
                }),
              )}
            </Svg>

            <Svg
              style={styles.wave}
              width="100%"
              height={124}
              viewBox="0 0 400 124"
              preserveAspectRatio="none"
            >
              <Path
                d="M0 34 C 52 14, 110 8, 166 26 C 230 46, 278 96, 338 92 C 364 90, 386 82, 400 74 L 400 124 L 0 124 Z"
                fill="#FFFFFF"
              />
            </Svg>
          </View>

          {/* Form */}
          <View style={styles.body}>
            <Text style={styles.title}>Sign in</Text>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={theme.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Text style={styles.label}>Email</Text>
            <View style={styles.inputRow}>
              <Ionicons name="mail-outline" size={18} color={DARK_TEXT} />
              <View style={styles.separator} />
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="demo@email.com"
                placeholderTextColor="#9A9A9A"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="next"
              />
            </View>

            <Text style={styles.label}>Password</Text>
            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={18} color={DARK_TEXT} />
              <View style={styles.separator} />
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••••"
                placeholderTextColor="#9A9A9A"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                returnKeyType="done"
                onSubmitEditing={() => void handleLogin()}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#8E8E8E"
                />
              </Pressable>
            </View>

            <View style={styles.optionsRow}>
              <Pressable
                style={styles.rememberRow}
                onPress={() => setRememberMe((v) => !v)}
                hitSlop={8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberMe }}
              >
                <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                  {rememberMe ? <Ionicons name="checkmark" size={13} color="#FFFFFF" /> : null}
                </View>
                <Text style={styles.rememberText}>Remember Me</Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  toastInfo("Forgot Password?", "Please contact your society administrator to reset your password.")
                }
                hitSlop={8}
              >
                <Text style={styles.linkText}>Forgot Password?</Text>
              </Pressable>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.button,
                loading && styles.buttonDisabled,
                pressed && { opacity: 0.9 },
              ]}
              onPress={() => void handleLogin()}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Sign in"
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Sign in</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const makeStyles = (_theme: ResolvedTheme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: CORAL },
    flex: { flex: 1 },
    scrollContent: {
      flexGrow: 1,
      backgroundColor: "#FFFFFF",
    },
    header: {
      width: "100%",
      backgroundColor: CORAL,
      overflow: "hidden",
    },
    wave: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: -1,
    },
    body: {
      flex: 1,
      backgroundColor: "#FFFFFF",
      paddingHorizontal: 26,
      paddingTop: 6,
    },
    title: {
      fontSize: 30,
      fontWeight: "800",
      color: DARK_TEXT,
      letterSpacing: 0.2,
      marginBottom: 22,
    },
    errorBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
      backgroundColor: "#FEE2E2",
      borderRadius: 8,
      padding: 10,
      marginBottom: 14,
    },
    errorText: {
      flex: 1,
      fontSize: 12,
      color: "#DC2626",
      lineHeight: 17,
    },
    label: {
      fontSize: 12,
      fontWeight: "700",
      color: DARK_TEXT,
      marginBottom: 2,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      height: 44,
      borderBottomWidth: 1.5,
      borderBottomColor: CORAL_LINE,
      marginBottom: 16,
    },
    separator: {
      width: StyleSheet.hairlineWidth,
      height: 18,
      backgroundColor: "#D8C4C4",
    },
    input: {
      flex: 1,
      fontSize: 14,
      color: DARK_TEXT,
      paddingVertical: 0,
    },
    optionsRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 2,
    },
    rememberRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    checkbox: {
      width: 17,
      height: 17,
      borderRadius: 4,
      borderWidth: 1.5,
      borderColor: "#C9C9C9",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#FFFFFF",
    },
    checkboxChecked: {
      backgroundColor: CORAL,
      borderColor: CORAL,
    },
    rememberText: {
      fontSize: 12,
      fontWeight: "600",
      color: "#4A4A4A",
    },
    linkText: {
      fontSize: 12,
      fontWeight: "700",
      color: CORAL,
    },
    button: {
      backgroundColor: CORAL_BUTTON,
      borderRadius: 10,
      height: 52,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 44,
      shadowColor: CORAL,
      shadowOpacity: 0.28,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 5 },
      elevation: 3,
    },
    buttonDisabled: { opacity: 0.7 },
    buttonText: {
      fontSize: 15,
      fontWeight: "700",
      color: "#FFFFFF",
    },
  });
