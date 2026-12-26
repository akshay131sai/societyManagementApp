import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { api } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import { formatRole } from "../theme";
import type { MeResponse, SocietyDashboard } from "../types";

export type TabKey = "dashboard" | "users" | "structure" | "flats";

interface DashboardScreenProps {
  me: MeResponse;
  onNavigate: (tab: TabKey) => void;
}

export function DashboardScreen({ me, onNavigate }: DashboardScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [data, setData] = useState<SocietyDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<SocietyDashboard>("/society/dashboard");
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const firstName = me.principal.display_name?.split(" ")[0] || "Admin";
  const society = me.society;
  const subscription = me.subscription;
  const roleEntries = Object.entries(data?.users_by_role ?? {});

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void load(true)}
          colors={[theme.primary]}
          tintColor={theme.primary}
        />
      }
    >
      <View style={styles.greeting}>
        <Text style={styles.title}>Good to see you, {firstName}</Text>
        <Text style={styles.subtitle}>
          {society
            ? `${society.name} · ${society.city}, ${society.state}`
            : "Your society at a glance"}
        </Text>
      </View>

      {subscription?.is_trial ? (
        <View style={styles.trialBanner}>
          <Ionicons name="time-outline" size={18} color={theme.info} />
          <View style={{ flex: 1 }}>
            <Text style={styles.trialTitle}>
              Trial · {subscription.days_remaining} days remaining
            </Text>
            <Text style={styles.trialText}>
              {subscription.plan_name ?? "Trial"} plan runs until {subscription.end_date}.
            </Text>
          </View>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator
          size="large"
          color={theme.primary}
          style={{ marginVertical: 32 }}
        />
      ) : (
        <>
          <View style={styles.grid}>
            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: theme.primarySubtle }]}>
                <Ionicons name="people" size={18} color={theme.primary} />
              </View>
              <Text style={styles.statValue}>{data?.total_users ?? 0}</Text>
              <Text style={styles.statLabel}>Society Members</Text>
              <Text style={styles.statHint}>{data?.active_users ?? 0} active</Text>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: theme.infoSubtle }]}>
                <Ionicons name="business" size={18} color={theme.info} />
              </View>
              <Text style={styles.statValue}>{data?.total_flats ?? 0}</Text>
              <Text style={styles.statLabel}>Flats</Text>
              <Text style={styles.statHint}>
                across {data?.total_buildings ?? 0} building(s)
              </Text>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: theme.successSubtle }]}>
                <Ionicons name="card" size={18} color={theme.success} />
              </View>
              <Text style={[styles.statValue, { fontSize: 16 }]}>
                {subscription?.status ?? "—"}
              </Text>
              <Text style={styles.statLabel}>Subscription</Text>
              <Text style={styles.statHint}>
                {subscription ? `${subscription.days_remaining} days left` : "No plan"}
              </Text>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: theme.purpleSubtle }]}>
                <Ionicons name="shield-checkmark" size={18} color={theme.purple} />
              </View>
              <Text style={styles.statValue}>{roleEntries.length || me.principal.roles.length}</Text>
              <Text style={styles.statLabel}>Active Roles</Text>
              <Text style={styles.statHint}>configured in society</Text>
            </View>
          </View>

          {roleEntries.length > 0 ? (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Members by Role</Text>
              {roleEntries.map(([code, count]) => (
                <View key={code} style={styles.roleRow}>
                  <Text style={styles.roleName}>{formatRole(code)}</Text>
                  <View style={styles.roleBadge}>
                    <Text style={styles.roleCount}>{count}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Quick Access</Text>

            <Pressable style={styles.quickRow} onPress={() => onNavigate("users")}>
              <View style={[styles.quickIcon, { backgroundColor: theme.primarySubtle }]}>
                <Ionicons name="people-outline" size={18} color={theme.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickTitle}>Users &amp; Roles</Text>
                <Text style={styles.quickHint}>Browse society members and role definitions</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </Pressable>

            <Pressable style={styles.quickRow} onPress={() => onNavigate("structure")}>
              <View style={[styles.quickIcon, { backgroundColor: theme.infoSubtle }]}>
                <Ionicons name="git-network-outline" size={18} color={theme.info} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickTitle}>Structure Tree</Text>
                <Text style={styles.quickHint}>Building → Block → Floor hierarchy</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </Pressable>

            <Pressable
              style={[styles.quickRow, { borderBottomWidth: 0 }]}
              onPress={() => onNavigate("flats")}
            >
              <View style={[styles.quickIcon, { backgroundColor: theme.successSubtle }]}>
                <Ionicons name="home-outline" size={18} color={theme.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickTitle}>Flats</Text>
                <Text style={styles.quickHint}>Search flats, occupancy, and area details</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </Pressable>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    greeting: { marginBottom: 16 },
    title: { fontSize: 22, fontWeight: "700", color: theme.text },
    subtitle: { fontSize: 13, color: theme.textMuted, marginTop: 2 },
    trialBanner: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      backgroundColor: theme.infoSubtle,
      borderRadius: Math.max(8, theme.radius - 2),
      padding: 12,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: theme.info,
    },
    trialTitle: { fontSize: 13, fontWeight: "700", color: theme.info },
    trialText: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
      marginBottom: 16,
    },
    statCard: {
      width: "48%",
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      padding: 14,
      borderWidth: 1,
      borderColor: theme.border,
    },
    statIcon: {
      width: 34,
      height: 34,
      borderRadius: Math.max(6, theme.radius - 4),
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 10,
    },
    statValue: { fontSize: 22, fontWeight: "700", color: theme.text },
    statLabel: { fontSize: 12, fontWeight: "600", color: theme.text, marginTop: 2 },
    statHint: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
    sectionCard: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      padding: 16,
      borderWidth: 1,
      borderColor: theme.border,
      marginBottom: 16,
    },
    sectionTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: theme.text,
      marginBottom: 10,
    },
    roleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    roleName: { fontSize: 13, color: theme.text },
    roleBadge: {
      backgroundColor: theme.primarySubtle,
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 999,
    },
    roleCount: { fontSize: 12, fontWeight: "700", color: theme.primary },
    quickRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    quickIcon: {
      width: 36,
      height: 36,
      borderRadius: Math.max(6, theme.radius - 4),
      alignItems: "center",
      justifyContent: "center",
    },
    quickTitle: { fontSize: 14, fontWeight: "600", color: theme.text },
    quickHint: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
  });
