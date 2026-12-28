import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import { toastError, toastWarning } from "../services/toast";
import { api, ApiError } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Page, Principal } from "../types";
import { showConfirm } from "../services/confirm";

export interface MaintenanceStaffMember {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  is_active: boolean;
  roles: string[];
}

type MaintRole = "MAINTENANCE" | "MAINTENANCE_ADMIN";

function roleLabel(roles: string[]): string {
  return roles.includes("MAINTENANCE_ADMIN") ? "Maintenance Admin" : "Maintenance Staff";
}

export function MaintenanceStaffScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [items, setItems] = useState<MaintenanceStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MaintenanceStaffMember | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleCode, setRoleCode] = useState<MaintRole>("MAINTENANCE");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.get<Page<MaintenanceStaffMember>>("/maintenance/staff", {
          page: 1,
          limit: 100,
          q: search.trim() || undefined,
          include_inactive: includeInactive ? "true" : undefined,
        });
        setItems(res.items ?? []);
        setError(null);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Could not load maintenance staff.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, includeInactive],
  );

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setFullName("");
    setEmail("");
    setPhone("");
    setRoleCode("MAINTENANCE");
    setIsActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (m: MaintenanceStaffMember) => {
    setEditing(m);
    setFullName(m.full_name);
    setEmail(m.email);
    setPhone(m.phone ?? "");
    setRoleCode(
      m.roles.includes("MAINTENANCE_ADMIN") ? "MAINTENANCE_ADMIN" : "MAINTENANCE",
    );
    setIsActive(m.is_active);
    setFormError(null);
    setModalOpen(true);
  };

  const save = async () => {
    if (fullName.trim().length < 2) {
      setFormError("Enter the staff member's full name.");
      return;
    }
    if (!editing && !email.trim()) {
      setFormError("Enter an email address.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await api.patch(`/maintenance/staff/${editing.id}`, {
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          role_code: roleCode,
          is_active: isActive,
        });
      } else {
        await api.post("/maintenance/staff", {
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || null,
          role_code: roleCode,
        });
      }
      setModalOpen(false);
      void load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save staff member.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (m: MaintenanceStaffMember) => {
    if (m.email.toLowerCase() === principal.email.toLowerCase()) {
      toastWarning("Not allowed", "You cannot delete your own account.");
      return;
    }
    showConfirm({
      title: `Remove ${m.full_name}?`,
      message: "They will lose access and be removed from assignment lists.",
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/maintenance/staff/${m.id}`);
            void load(true);
          } catch (e) {
            toastError("Error", e instanceof ApiError ? e.message : "Could not delete staff member.");
          }
        })();
      },
    });
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={items}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            colors={[theme.primary]}
            tintColor={theme.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerWrap}>
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={18} color={theme.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search maintenance staff…"
                placeholderTextColor={theme.textMuted}
                value={search}
                onChangeText={setSearch}
              />
              {search ? (
                <Pressable onPress={() => setSearch("")}>
                  <Ionicons name="close-circle" size={18} color={theme.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.metaBar}>
              <Pressable
                style={styles.toggleRow}
                onPress={() => setIncludeInactive((v) => !v)}
              >
                <Ionicons
                  name={includeInactive ? "checkbox" : "square-outline"}
                  size={18}
                  color={includeInactive ? theme.primary : theme.textMuted}
                />
                <Text style={styles.metaText}>Show inactive ({items.length})</Text>
              </Pressable>
              <Pressable style={styles.addBtn} onPress={openAdd}>
                <Ionicons name="person-add-outline" size={15} color={theme.primaryForeground} />
                <Text style={styles.addBtnText}>Add Staff</Text>
              </Pressable>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
          ) : (
            <View style={styles.emptyBox}>
              <Ionicons name="people-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>No maintenance staff yet</Text>
              <Text style={styles.metaText}>
                Add staff members so complaints and tasks can be assigned to them.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const isAdmin = item.roles.includes("MAINTENANCE_ADMIN");
          return (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.full_name}</Text>
                  <Text style={styles.metaText}>{item.email}</Text>
                  {item.phone ? <Text style={styles.metaText}>📞 {item.phone}</Text> : null}
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: isAdmin ? theme.primarySubtle : theme.infoSubtle },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: isAdmin ? theme.primary : theme.info },
                      ]}
                    >
                      {roleLabel(item.roles)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: item.is_active ? theme.successSubtle : theme.surfaceAlt },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: item.is_active ? theme.success : theme.textMuted },
                      ]}
                    >
                      {item.is_active ? "Active" : "Inactive"}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.actionRow}>
                <Pressable style={styles.editBtn} onPress={() => openEdit(item)}>
                  <Ionicons name="create-outline" size={14} color={theme.text} />
                  <Text style={styles.editBtnText}>Edit</Text>
                </Pressable>
                <Pressable style={styles.delBtn} onPress={() => confirmDelete(item)}>
                  <Ionicons name="trash-outline" size={14} color={theme.danger} />
                  <Text style={styles.delBtnText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          );
        }}
      />

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalSheet}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>
                {editing ? "Edit Staff Member" : "Add Maintenance Staff"}
              </Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>

            {formError ? (
              <View style={[styles.errorBox, { marginTop: 10 }]}>
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            ) : null}

            <Text style={styles.label}>Full Name *</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Rajesh Kumar"
              placeholderTextColor={theme.textMuted}
            />

            {!editing ? (
              <>
                <Text style={styles.label}>Email *</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="rajesh.maint@society.in"
                  placeholderTextColor={theme.textMuted}
                />
              </>
            ) : null}

            <Text style={styles.label}>Mobile Number (10 digits, optional)</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="9876543210"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Role *</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(
                [
                  { code: "MAINTENANCE", label: "Maintenance Staff" },
                  { code: "MAINTENANCE_ADMIN", label: "Maintenance Admin" },
                ] as const
              ).map((r) => {
                const selected = roleCode === r.code;
                return (
                  <Pressable
                    key={r.code}
                    style={[
                      styles.roleBtn,
                      selected && {
                        borderColor: theme.primary,
                        backgroundColor: theme.primarySubtle,
                      },
                    ]}
                    onPress={() => setRoleCode(r.code)}
                  >
                    <Text
                      style={[
                        styles.roleBtnText,
                        selected && { color: theme.primary, fontWeight: "700" },
                      ]}
                    >
                      {r.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {editing ? (
              <View style={[styles.rowBetween, { marginTop: 14 }]}>
                <Text style={styles.label}>Active account</Text>
                <Switch
                  value={isActive}
                  onValueChange={setIsActive}
                  trackColor={{ false: theme.border, true: theme.primary }}
                />
              </View>
            ) : null}

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, saving && { opacity: 0.65 }]}
                disabled={saving}
                onPress={() => void save()}
              >
                <Text style={styles.saveText}>
                  {saving ? "Saving…" : editing ? "Save Changes" : "Add Staff"}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.background },
    listContent: { padding: 14, paddingBottom: 32 },
    headerWrap: { marginBottom: 10 },
    searchBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
      paddingHorizontal: 12,
      marginBottom: 10,
    },
    searchInput: { flex: 1, fontSize: 14, color: theme.text },
    metaBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    toggleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    metaText: { fontSize: 12, color: theme.textMuted },
    addBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: theme.primary,
    },
    addBtnText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    rowBetween: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
    },
    name: { fontSize: 15, fontWeight: "700", color: theme.text },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 10, fontWeight: "700" },
    actionRow: {
      flexDirection: "row",
      gap: 8,
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    editBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surfaceAlt,
    },
    editBtnText: { fontSize: 12, fontWeight: "600", color: theme.text },
    delBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: theme.dangerSubtle,
    },
    delBtnText: { fontSize: 12, fontWeight: "600", color: theme.danger },
    emptyBox: {
      backgroundColor: theme.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: theme.border,
      padding: 32,
      alignItems: "center",
      gap: 6,
      marginTop: 12,
    },
    emptyTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
    errorBox: {
      backgroundColor: theme.dangerSubtle,
      borderRadius: 8,
      padding: 10,
      marginBottom: 8,
    },
    errorText: { fontSize: 12, color: theme.danger },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalScroll: { maxHeight: "90%" },
    modalSheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      padding: 20,
      paddingBottom: 34,
    },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 12, marginBottom: 4 },
    input: {
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: theme.text,
    },
    roleBtn: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.background,
    },
    roleBtnText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 18 },
    cancelBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: "center",
    },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 8,
      backgroundColor: theme.primary,
      alignItems: "center",
    },
    saveText: { fontSize: 14, fontWeight: "700", color: theme.primaryForeground },
  });
