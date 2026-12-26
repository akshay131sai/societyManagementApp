import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { api } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import { formatRole } from "../theme";
import type { Page, Role, TenantUser } from "../types";

export function UsersScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [uRes, rRes] = await Promise.all([
        api.get<Page<TenantUser>>("/users", { page: 1, limit: 100 }),
        api.get<Role[]>("/roles").catch(() => []),
      ]);
      setUsers(Array.isArray(uRes) ? uRes : uRes?.items ?? []);
      setRoles(Array.isArray(rRes) ? rRes : []);
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const roleCodes = useMemo(() => {
    const set = new Set<string>();
    for (const r of roles) set.add(r.code);
    for (const u of users) for (const rc of u.roles ?? []) set.add(rc);
    return Array.from(set);
  }, [roles, users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && !(u.roles ?? []).includes(roleFilter)) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  return (
    <View style={styles.flex}>
      {/* Sub-tabs */}
      <View style={styles.segmentWrap}>
        <View style={styles.segment}>
          <Pressable
            style={[styles.segmentBtn, tab === "users" && styles.segmentBtnActive]}
            onPress={() => setTab("users")}
          >
            <Text style={[styles.segmentText, tab === "users" && styles.segmentTextActive]}>
              Users ({users.length})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segmentBtn, tab === "roles" && styles.segmentBtnActive]}
            onPress={() => setTab("roles")}
          >
            <Text style={[styles.segmentText, tab === "roles" && styles.segmentTextActive]}>
              Roles ({roles.length})
            </Text>
          </Pressable>
        </View>
      </View>

      {tab === "users" ? (
        <ScrollView
          style={styles.flex}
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
          <View style={styles.searchRow}>
            <Ionicons name="search-outline" size={16} color={theme.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search name, email, phone…"
              placeholderTextColor={theme.textMuted}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {["ALL", ...roleCodes].map((code) => {
              const active = roleFilter === code;
              return (
                <Pressable
                  key={code}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setRoleFilter(code)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {code === "ALL" ? "All Roles" : formatRole(code)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {loading ? (
            <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
          ) : filteredUsers.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyText}>No users found.</Text>
            </View>
          ) : (
            filteredUsers.map((user) => (
              <View key={user.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {(user.full_name || user.email).slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{user.full_name}</Text>
                    <Text style={styles.email}>{user.email}</Text>
                    {user.phone ? <Text style={styles.meta}>{user.phone}</Text> : null}
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: user.is_active
                          ? theme.successSubtle
                          : theme.dangerSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: user.is_active ? theme.success : theme.danger },
                      ]}
                    >
                      {user.is_active ? "Active" : "Inactive"}
                    </Text>
                  </View>
                </View>

                <View style={styles.badgeRow}>
                  {(user.roles ?? []).map((r) => (
                    <View key={r} style={styles.roleTag}>
                      <Text style={styles.roleTagText}>{formatRole(r)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.flex}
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
          {loading ? (
            <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
          ) : roles.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="shield-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyText}>No roles available.</Text>
            </View>
          ) : (
            roles.map((role) => (
              <View key={role.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={[styles.avatar, { backgroundColor: theme.purpleSubtle }]}>
                    <Ionicons name="shield-checkmark" size={18} color={theme.purple} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{role.name || formatRole(role.code)}</Text>
                    <Text style={styles.email}>{role.code}</Text>
                  </View>
                  {role.is_system ? (
                    <View style={styles.roleTag}>
                      <Text style={styles.roleTagText}>System</Text>
                    </View>
                  ) : null}
                </View>
                {role.description ? <Text style={styles.roleDesc}>{role.description}</Text> : null}
                {typeof role.permission_count === "number" || role.permissions ? (
                  <Text style={[styles.meta, { marginTop: 6 }]}>
                    {role.permission_count ?? role.permissions?.length ?? 0} permission(s)
                  </Text>
                ) : null}
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    segmentWrap: {
      paddingHorizontal: 16,
      paddingTop: 12,
      backgroundColor: theme.background,
    },
    segment: {
      flexDirection: "row",
      backgroundColor: theme.surface,
      borderRadius: Math.max(8, theme.radius - 4),
      padding: 3,
      borderWidth: 1,
      borderColor: theme.border,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 8,
      alignItems: "center",
      borderRadius: Math.max(6, theme.radius - 6),
    },
    segmentBtnActive: { backgroundColor: theme.primary },
    segmentText: { fontSize: 13, fontWeight: "600", color: theme.textMuted },
    segmentTextActive: { color: theme.primaryForeground },
    searchRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: theme.surface,
      borderRadius: Math.max(8, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 12,
      height: 42,
      marginBottom: 10,
    },
    searchInput: { flex: 1, fontSize: 13, color: theme.text },
    chipRow: { gap: 8, paddingBottom: 12 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    chipActive: {
      borderColor: theme.primary,
      backgroundColor: theme.primarySubtle,
    },
    chipText: { fontSize: 12, color: theme.textMuted, fontWeight: "500" },
    chipTextActive: { color: theme.primary, fontWeight: "700" },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      padding: 14,
      borderWidth: 1,
      borderColor: theme.border,
      marginBottom: 10,
    },
    cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
    avatar: {
      width: 38,
      height: 38,
      borderRadius: Math.max(8, theme.radius - 2),
      backgroundColor: theme.primarySubtle,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: { fontSize: 16, fontWeight: "700", color: theme.primary },
    name: { fontSize: 14, fontWeight: "700", color: theme.text },
    email: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
    meta: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    statusText: { fontSize: 11, fontWeight: "700" },
    badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
    roleTag: {
      backgroundColor: theme.surfaceAlt,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    roleTagText: { fontSize: 11, fontWeight: "600", color: theme.text },
    roleDesc: { fontSize: 12, color: theme.textMuted, marginTop: 8, lineHeight: 17 },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
  });
