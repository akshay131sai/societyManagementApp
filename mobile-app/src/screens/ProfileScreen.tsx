import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "../components/Avatar";
import { COLORS, formatRole } from "../theme";
import type { MeResponse } from "../types";

interface ProfileScreenProps {
  me: MeResponse;
  onSignOut: () => void;
}

export function ProfileScreen({ me, onSignOut }: ProfileScreenProps) {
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
        <InfoRow label="Display Name" value={displayName} />
        <InfoRow label="Email" value={me.principal.email} />
        <InfoRow label="Society" value={me.society?.name ?? "—"} />
        <InfoRow
          label="Location"
          value={
            me.society
              ? `${me.society.city}, ${me.society.state}`
              : "—"
          }
        />
        <InfoRow label="Total Flats" value={String(me.society?.total_flats ?? 0)} />
        <InfoRow label="Auth Mode" value={me.auth_provider || "dev"} isLast />
      </View>

      {/* Subscription Details */}
      {me.subscription ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Subscription</Text>
          <InfoRow label="Plan" value={me.subscription.plan_name ?? "—"} />
          <InfoRow label="Status" value={me.subscription.status} />
          <InfoRow
            label="Days Remaining"
            value={`${me.subscription.days_remaining} days`}
          />
          <InfoRow label="Valid Until" value={me.subscription.end_date} isLast />
        </View>
      ) : null}

      {/* Sign Out */}
      <Pressable style={styles.signOutBtn} onPress={onSignOut}>
        <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
        <Text style={styles.signOutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

function InfoRow({
  label,
  value,
  isLast,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.infoRow, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32 },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    alignItems: "center",
    marginBottom: 16,
  },
  name: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.text,
    marginTop: 12,
  },
  email: {
    fontSize: 13,
    color: COLORS.textMuted,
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
    backgroundColor: COLORS.primarySubtle,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  roleText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.primary,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textMuted,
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
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  infoLabel: { fontSize: 13, color: COLORS.textMuted },
  infoValue: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
    flexShrink: 1,
    textAlign: "right",
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.dangerSubtle,
    borderRadius: 12,
    paddingVertical: 13,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.danger,
  },
});
