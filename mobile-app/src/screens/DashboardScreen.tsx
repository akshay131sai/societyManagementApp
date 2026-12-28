import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import type { MeResponse, ResidentDashboardData, SocietyDashboard } from "../types";

export type TabKey =
  | "dashboard"
  | "users"
  | "structure"
  | "flats"
  | "family"
  | "bills"
  | "payments"
  | "pets"
  | "complaints"
  | "visitors"
  | "amenities";

interface DashboardScreenProps {
  me: MeResponse;
  onNavigate: (tab: TabKey) => void;
  onEnterCommunity?: () => void;
}

const RESIDENT_ROLES = new Set(["FLAT_OWNER", "FLAT_CO_ADMIN", "FLAT_MEMBER", "FLAT_CHILD"]);

function isResidentPrincipal(me: MeResponse): boolean {
  const hasSocietyWide =
    me.principal.roles.includes("SOCIETY_ADMIN") ||
    me.principal.permissions.includes("billing.read_all") ||
    me.principal.permissions.includes("resident.manage");
  if (hasSocietyWide) return false;
  return (
    me.principal.roles.some((r) => RESIDENT_ROLES.has(r)) ||
    (me.principal.flat_ids?.length ?? 0) > 0
  );
}

function money(val: string | number | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return `₹${val ?? "0"}`;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function DashboardScreen({ me, onNavigate, onEnterCommunity }: DashboardScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const isResident = useMemo(() => isResidentPrincipal(me), [me]);

  const [societyData, setSocietyData] = useState<SocietyDashboard | null>(null);
  const [residentData, setResidentData] = useState<ResidentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        if (isResident) {
          const res = await api.get<ResidentDashboardData>("/dashboard/resident");
          setResidentData(res);
        } else {
          const res = await api.get<SocietyDashboard>("/society/dashboard");
          setSocietyData(res);
        }
      } catch {
        if (isResident) setResidentData(null);
        else setSocietyData(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isResident],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const firstName = me.principal.display_name?.split(" ")[0] || "there";
  const society = me.society;
  const subscription = me.subscription;

  if (isResident) {
    const flat = residentData?.flats?.[0];
    const outstanding = Number(residentData?.outstanding ?? 0);
    const activeRole =
      residentData?.active_roles?.[0] ?? me.principal.roles[0] ?? "FLAT_OWNER";
    const subStatus = residentData?.subscription_status ?? subscription?.status ?? "—";
    const subDays =
      residentData?.subscription_days_remaining ?? subscription?.days_remaining ?? 0;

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
          <Text style={styles.title}>Hello, {firstName}</Text>
          <Text style={styles.subtitle}>
            {flat
              ? `${flat.flat_number}${flat.building_name ? ` · ${flat.building_name}` : ""}${society ? ` · ${society.name}` : ""}`
              : society?.name ?? "Your flat at a glance"}
          </Text>
          {onEnterCommunity ? (
            <Pressable style={styles.communityBtn} onPress={onEnterCommunity}>
              <Ionicons name="sparkles" size={17} color="#FFFFFF" />
              <Text style={styles.communityBtnText}>Community</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginVertical: 32 }} />
        ) : (
          <>
            {/* Amount Due Hero Card */}
            <Pressable
              style={[
                styles.heroCard,
                (residentData?.overdue_count ?? 0) > 0 && {
                  backgroundColor: theme.dangerSubtle,
                  borderColor: theme.danger,
                },
              ]}
              onPress={() => onNavigate("bills")}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.heroEyebrow}>
                  {outstanding > 0 ? "AMOUNT DUE" : "YOU'RE ALL PAID UP"}
                </Text>
                <Text style={styles.heroAmount}>{money(outstanding)}</Text>
                {residentData?.next_due ? (
                  <Text style={styles.statHint}>
                    {residentData.next_due.is_overdue
                      ? `Overdue by ${Math.abs(residentData.next_due.days_until_due)} day(s)`
                      : `Due ${residentData.next_due.due_date} · ${residentData.next_due.period_label}`}
                  </Text>
                ) : (
                  <Text style={styles.statHint}>No pending dues for your flat</Text>
                )}
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.primary} />
            </Pressable>

            {/* Flat Admin Core Metrics */}
            <View style={styles.grid}>
              <View style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: theme.primarySubtle }]}>
                  <Ionicons name="people" size={18} color={theme.primary} />
                </View>
                <Text style={styles.statValue}>
                  {residentData?.household_members_count ?? 0}
                </Text>
                <Text style={styles.statLabel}>Members in Flat</Text>
                <Text style={styles.statHint}>
                  {residentData?.residents_count ?? 0} resident(s) ·{" "}
                  {residentData?.family_members_count ?? 0} family
                </Text>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: theme.infoSubtle }]}>
                  <Ionicons name="people-circle" size={18} color={theme.info} />
                </View>
                <Text style={styles.statValue}>
                  {residentData?.family_members_count ?? 0}
                </Text>
                <Text style={styles.statLabel}>Family Members</Text>
                <Text style={styles.statHint}>
                  {flat ? `in ${flat.flat_number}` : "No flat linked"}
                </Text>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: theme.purpleSubtle }]}>
                  <Ionicons name="shield-checkmark" size={18} color={theme.purple} />
                </View>
                <Text style={[styles.statValue, { fontSize: 15 }]} numberOfLines={1}>
                  {formatRole(activeRole)}
                </Text>
                <Text style={styles.statLabel}>Active Role</Text>
                <Text style={styles.statHint}>
                  {(residentData?.active_roles?.length || me.principal.roles.length)} assigned
                </Text>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: theme.successSubtle }]}>
                  <Ionicons name="card" size={18} color={theme.success} />
                </View>
                <Text style={[styles.statValue, { fontSize: 15 }]}>{subStatus}</Text>
                <Text style={styles.statLabel}>Subscription</Text>
                <Text style={styles.statHint}>{subDays} days remaining</Text>
              </View>
            </View>

            {/* Flat Assets */}
            <View style={styles.grid}>
              <View style={styles.miniCard}>
                <Ionicons name="car-outline" size={18} color={theme.info} />
                <Text style={styles.miniVal}>{residentData?.vehicles ?? 0}</Text>
                <Text style={styles.miniLbl}>Vehicles</Text>
              </View>
              <View style={styles.miniCard}>
                <Ionicons name="car-sport-outline" size={18} color={theme.primary} />
                <Text style={styles.miniVal}>{residentData?.parking_slots ?? 0}</Text>
                <Text style={styles.miniLbl}>Parking</Text>
              </View>
              <View style={styles.miniCard}>
                <Ionicons name="paw-outline" size={18} color={theme.warning} />
                <Text style={styles.miniVal}>{residentData?.pets ?? 0}</Text>
                <Text style={styles.miniLbl}>Pets</Text>
              </View>
            </View>

            {/* Important Updates & Due Status */}
            {((residentData?.important_items?.length ?? 0) > 0 ||
              (residentData?.vaccination_summary?.infants_count ?? 0) > 0) ? (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Important Updates &amp; Due Status</Text>
                {residentData?.vaccination_summary &&
                residentData.vaccination_summary.infants_count > 0 ? (
                  <View style={styles.vacPillRow}>
                    <View style={[styles.vacPill, { backgroundColor: theme.dangerSubtle }]}>
                      <Text style={[styles.vacPillText, { color: theme.danger }]}>
                        {residentData.vaccination_summary.overdue} Overdue
                      </Text>
                    </View>
                    <View style={[styles.vacPill, { backgroundColor: theme.warningSubtle }]}>
                      <Text style={[styles.vacPillText, { color: theme.warning }]}>
                        {residentData.vaccination_summary.due_soon} Due Soon
                      </Text>
                    </View>
                    <View style={[styles.vacPill, { backgroundColor: theme.infoSubtle }]}>
                      <Text style={[styles.vacPillText, { color: theme.info }]}>
                        {residentData.vaccination_summary.upcoming} Upcoming
                      </Text>
                    </View>
                    <View style={[styles.vacPill, { backgroundColor: theme.successSubtle }]}>
                      <Text style={[styles.vacPillText, { color: theme.success }]}>
                        {residentData.vaccination_summary.completed} Done
                      </Text>
                    </View>
                  </View>
                ) : null}

                {(residentData?.important_items ?? []).slice(0, 8).map((item, idx) => {
                  const tone =
                    item.status === "OVERDUE"
                      ? { bg: theme.dangerSubtle, color: theme.danger }
                      : item.status === "DUE_SOON"
                        ? { bg: theme.warningSubtle, color: theme.warning }
                        : item.status === "COMPLETED"
                          ? { bg: theme.successSubtle, color: theme.success }
                          : { bg: theme.infoSubtle, color: theme.info };
                  const target: TabKey =
                    item.category === "VACCINATION"
                      ? "family"
                      : item.category === "PET_VACCINATION"
                        ? "pets"
                        : "bills";
                  return (
                    <Pressable
                      key={`${item.category}-${item.title}-${idx}`}
                      style={[
                        styles.alertRow,
                        idx === Math.min(8, residentData?.important_items?.length ?? 0) - 1 && {
                          borderBottomWidth: 0,
                        },
                      ]}
                      onPress={() => onNavigate(target)}
                    >
                      <Ionicons
                        name={
                          item.category === "VACCINATION"
                            ? "medkit-outline"
                            : item.category === "PET_VACCINATION"
                              ? "paw-outline"
                              : "receipt-outline"
                        }
                        size={17}
                        color={tone.color}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.alertTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.statHint} numberOfLines={1}>
                          {item.subtitle}
                          {item.due_date ? ` · Due ${item.due_date}` : ""}
                        </Text>
                      </View>
                      <View style={[styles.vacPill, { backgroundColor: tone.bg }]}>
                        <Text style={[styles.vacPillText, { color: tone.color }]}>
                          {item.status.replace("_", " ")}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {/* Flat Quick Access */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>My Flat Quick Access</Text>

              {me.principal.permissions.includes("family.manage") ? (
                <QuickLink
                  icon="people-circle-outline"
                  color={theme.primary}
                  bg={theme.primarySubtle}
                  title="My Family"
                  hint="Manage household members and logins"
                  onPress={() => onNavigate("family")}
                  styles={styles}
                  theme={theme}
                />
              ) : null}
              <QuickLink
                icon="home-outline"
                color={theme.info}
                bg={theme.infoSubtle}
                title="My Flat"
                hint={flat ? `${flat.flat_number} · ${flat.area_sqft ?? "—"} sqft` : "View flat details"}
                onPress={() => onNavigate("flats")}
                styles={styles}
                theme={theme}
              />
              <QuickLink
                icon="wallet-outline"
                color={theme.success}
                bg={theme.successSubtle}
                title="Payments"
                hint={`Paid this year: ${money(residentData?.paid_this_year)}`}
                onPress={() => onNavigate("payments")}
                styles={styles}
                theme={theme}
              />
              <QuickLink
                icon="chatbox-ellipses-outline"
                color={theme.warning}
                bg={theme.warningSubtle}
                title="Complaints"
                hint="Raise or track your tickets"
                onPress={() => onNavigate("complaints")}
                styles={styles}
                theme={theme}
                isLast
              />
            </View>
          </>
        )}
      </ScrollView>
    );
  }

  const roleEntries = Object.entries(societyData?.users_by_role ?? {});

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
        {onEnterCommunity ? (
          <Pressable style={styles.communityBtn} onPress={onEnterCommunity}>
            <Ionicons name="sparkles" size={17} color="#FFFFFF" />
            <Text style={styles.communityBtnText}>Community</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </Pressable>
        ) : null}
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
              <Text style={styles.statValue}>{societyData?.total_users ?? 0}</Text>
              <Text style={styles.statLabel}>Society Members</Text>
              <Text style={styles.statHint}>{societyData?.active_users ?? 0} active</Text>
            </View>

            <View style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: theme.infoSubtle }]}>
                <Ionicons name="business" size={18} color={theme.info} />
              </View>
              <Text style={styles.statValue}>{societyData?.total_flats ?? 0}</Text>
              <Text style={styles.statLabel}>Flats</Text>
              <Text style={styles.statHint}>
                across {societyData?.total_buildings ?? 0} building(s)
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
            <QuickLink
              icon="people-outline"
              color={theme.primary}
              bg={theme.primarySubtle}
              title="Users & Roles"
              hint="Browse society members and role definitions"
              onPress={() => onNavigate("users")}
              styles={styles}
              theme={theme}
            />
            <QuickLink
              icon="git-network-outline"
              color={theme.info}
              bg={theme.infoSubtle}
              title="Structure Tree"
              hint="Building → Block → Floor hierarchy"
              onPress={() => onNavigate("structure")}
              styles={styles}
              theme={theme}
            />
            <QuickLink
              icon="home-outline"
              color={theme.success}
              bg={theme.successSubtle}
              title="Flats"
              hint="Search flats, occupancy, and area details"
              onPress={() => onNavigate("flats")}
              styles={styles}
              theme={theme}
            />
            {me.principal.permissions.includes("notification.read") ? (
              <QuickLink
                icon="notifications-outline"
                color={theme.warning}
                bg={theme.warningSubtle}
                title="Test Push Notification"
                hint="Verify Firebase FCM & Expo push delivery now"
                onPress={() => {
                  void api
                    .post<{
                      recipients: number;
                      devices_targeted: number;
                      expo_sent: number;
                      fcm_sent: number;
                      failed: number;
                      fcm_configured: boolean;
                      fcm_project_id: string | null;
                    }>("/notifications/test-push", { target: "self" })
                    .then((res) =>
                      Alert.alert(
                        "Test Push Sent",
                        `FCM: ${res.fcm_configured ? `Ready (${res.fcm_project_id})` : "Not configured"}\nUsers: ${res.recipients} · Devices: ${res.devices_targeted}\nFCM sent: ${res.fcm_sent} · Expo sent: ${res.expo_sent} · Failed: ${res.failed}`,
                      ),
                    )
                    .catch((e) =>
                      Alert.alert(
                        "Test Push Failed",
                        e instanceof Error ? e.message : "Could not send test push.",
                      ),
                    );
                }}
                styles={styles}
                theme={theme}
                isLast
              />
            ) : null}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function QuickLink({
  icon,
  color,
  bg,
  title,
  hint,
  onPress,
  styles,
  theme,
  isLast,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bg: string;
  title: string;
  hint: string;
  onPress: () => void;
  styles: ReturnType<typeof makeStyles>;
  theme: ResolvedTheme;
  isLast?: boolean;
}) {
  return (
    <Pressable
      style={[styles.quickRow, isLast && { borderBottomWidth: 0 }]}
      onPress={onPress}
    >
      <View style={[styles.quickIcon, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.quickTitle}>{title}</Text>
        <Text style={styles.quickHint}>{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </Pressable>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    greeting: { marginBottom: 16 },
    title: { fontSize: 22, fontWeight: "700", color: theme.text },
    subtitle: { fontSize: 13, color: theme.textMuted, marginTop: 2 },
    communityBtn: {
      marginTop: 12,
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: "#4F46E5",
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 12,
    },
    communityBtnText: {
      fontSize: 14,
      fontWeight: "700",
      color: "#FFFFFF",
    },
    heroCard: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.surface,
      borderRadius: Math.max(12, theme.radius),
      padding: 16,
      marginBottom: 14,
      borderWidth: 1,
      borderColor: theme.border,
    },
    heroEyebrow: {
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 0.7,
      color: theme.textMuted,
    },
    heroAmount: { fontSize: 28, fontWeight: "800", color: theme.text, marginTop: 2 },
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
      gap: 10,
      marginBottom: 14,
    },
    statCard: {
      width: "48%",
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      padding: 14,
      borderWidth: 1,
      borderColor: theme.border,
    },
    miniCard: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      padding: 12,
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: "center",
      gap: 3,
    },
    miniVal: { fontSize: 18, fontWeight: "700", color: theme.text },
    miniLbl: { fontSize: 11, color: theme.textMuted, fontWeight: "600" },
    vacPillRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
    vacPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    vacPillText: { fontSize: 10, fontWeight: "700" },
    alertRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    alertTitle: { fontSize: 13, fontWeight: "600", color: theme.text },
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
