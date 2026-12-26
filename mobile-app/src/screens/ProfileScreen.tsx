import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "../components/Avatar";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import { formatRole } from "../theme";
import type { MeResponse } from "../types";

interface ProfileScreenProps {
  me: MeResponse;
  onSignOut: () => void;
}

export function ProfileScreen({ me, onSignOut }: ProfileScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const displayName = me.principal.display_name || me.principal.email;
  const roles = me.principal.roles ?? [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Card */}
      <View style={styles.heroCard}>
        <Avatar name={displayName} imageUrl={null} size={76} />
        <Text style={styles.name}>{displayName}</Text>
        <Text style={styles.email}>{me.principal.email}</Text>
        <View style={styles.roleRow}>
          {roles.map((r) => (
            <View key={r} style={styles.rolePill}>
              <Text style={styles.roleText}>{formatRole(r)}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Account Details */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Account &amp; Society</Text>
        <InfoRow label="Display Name" value={displayName} styles={styles} />
        <InfoRow label="Email" value={me.principal.email} styles={styles} />
        <InfoRow label="Society" value={me.society?.name ?? "—"} styles={styles} />
        <InfoRow
          label="Location"
          value={me.society ? `${me.society.city}, ${me.society.state}` : "—"}
          styles={styles}
        />
        <InfoRow
          label="Total Flats"
          value={String(me.society?.total_flats ?? 0)}
          styles={styles}
        />
        <InfoRow label="Auth Mode" value={me.auth_provider || "dev"} isLast styles={styles} />
      </View>

      {/* Subscription Details */}
      {me.subscription ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Subscription</Text>
          <InfoRow label="Plan" value={me.subscription.plan_name ?? "—"} styles={styles} />
          <InfoRow label="Status" value={me.subscription.status} styles={styles} />
          <InfoRow
            label="Days Remaining"
            value={`${me.subscription.days_remaining} days`}
            styles={styles}
          />
          <InfoRow label="Valid Until" value={me.subscription.end_date} isLast styles={styles} />
        </View>
      ) : null}

      {/* Sign Out */}
      <Pressable style={styles.signOutBtn} onPress={onSignOut}>
        <Ionicons name="log-out-outline" size={18} color={theme.danger} />
        <Text style={styles.signOutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

function InfoRow({
  label,
  value,
  isLast,
  styles,
}: {
  label: string;
  value: string;
  isLast?: boolean;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={[styles.infoRow, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    heroCard: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 24,
      alignItems: "center",
      marginBottom: 16,
    },
    name: {
      fontSize: 20,
      fontWeight: "700",
      color: theme.text,
      marginTop: 12,
    },
    email: {
      fontSize: 13,
      color: theme.textMuted,
      marginTop: 2,
    },
    roleRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: 6,
      marginTop: 10,
    },
    rolePill: {
      backgroundColor: theme.primarySubtle,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    roleText: {
      fontSize: 11,
      fontWeight: "700",
      color: theme.primary,
    },
    sectionCard: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 16,
      paddingVertical: 14,
      marginBottom: 16,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: theme.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginBottom: 8,
    },
    infoRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      gap: 12,
    },
    infoLabel: { fontSize: 13, color: theme.textMuted },
    infoValue: {
      fontSize: 13,
      fontWeight: "600",
      color: theme.text,
      flexShrink: 1,
      textAlign: "right",
    },
    signOutBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: theme.dangerSubtle,
      borderRadius: Math.max(8, theme.radius - 2),
      paddingVertical: 13,
    },
    signOutText: {
      fontSize: 14,
      fontWeight: "700",
      color: theme.danger,
    },
  });
