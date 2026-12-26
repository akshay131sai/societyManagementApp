import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useAppTheme, type ResolvedTheme } from "../ThemeContext";

interface ComingSoonScreenProps {
  label: string;
  routeKey: string;
}

export function ComingSoonScreen({ label, routeKey }: ComingSoonScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.iconBox}>
          <Ionicons name="construct-outline" size={28} color={theme.primary} />
        </View>
        <Text style={styles.title}>{label}</Text>
        <Text style={styles.description}>
          This module is available in the NestFlow web app and will be enabled on mobile
          shortly.
        </Text>
        <View style={styles.pill}>
          <Text style={styles.pillText}>Route: {routeKey}</Text>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
      alignItems: "center",
      justifyContent: "center",
      padding: 20,
    },
    card: {
      width: "100%",
      maxWidth: 360,
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 24,
      alignItems: "center",
    },
    iconBox: {
      width: 56,
      height: 56,
      borderRadius: Math.max(10, theme.radius),
      backgroundColor: theme.primarySubtle,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 14,
    },
    title: {
      fontSize: 18,
      fontWeight: "700",
      color: theme.text,
      marginBottom: 6,
    },
    description: {
      fontSize: 13,
      color: theme.textMuted,
      textAlign: "center",
      lineHeight: 19,
    },
    pill: {
      marginTop: 14,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: theme.surfaceAlt,
      borderWidth: 1,
      borderColor: theme.border,
    },
    pillText: {
      fontSize: 11,
      fontWeight: "600",
      color: theme.textMuted,
    },
  });
