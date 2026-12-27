import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { api, ApiError } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import { formatRole } from "../theme";
import type { Page, Principal, Role, TenantUser } from "../types";

const SCREEN_PERMISSIONS: { key: string; label: string; group: string }[] = [
  { key: "building.read", label: "Buildings / Structure", group: "Structure" },
  { key: "flat.read", label: "Flats", group: "Structure" },
  { key: "resident.read", label: "Residents", group: "Structure" },
  { key: "billing.manage_template", label: "Bill Templates & Builder", group: "Billing" },
  { key: "billing.read", label: "Bills", group: "Billing" },
  { key: "payment.read", label: "Payments", group: "Billing" },
  { key: "water.read", label: "Water", group: "Utilities & Assets" },
  { key: "electricity.read", label: "Electricity", group: "Utilities & Assets" },
  { key: "parking.read", label: "Parking", group: "Utilities & Assets" },
  { key: "vehicle.read", label: "Vehicles", group: "Utilities & Assets" },
  { key: "pet.read", label: "Pets", group: "Utilities & Assets" },
  { key: "complaint.read", label: "Complaints", group: "Operations" },
  { key: "maintenance.read", label: "Maintenance", group: "Operations" },
  { key: "housekeeping.read", label: "Housekeeping", group: "Operations" },
  { key: "security.read", label: "Security", group: "Operations" },
  { key: "visitor.read", label: "Visitors", group: "Operations" },
  { key: "notice.read", label: "Notices", group: "Community" },
  { key: "amenity.read", label: "Amenities", group: "Community" },
  { key: "report.read", label: "Reports", group: "Administration" },
  { key: "user.read", label: "Users / Members", group: "Administration" },
  { key: "theme.update", label: "Appearance", group: "Administration" },
  { key: "society.settings.manage", label: "Society Settings", group: "Administration" },
];

function toRoleCode(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

interface UsersScreenProps {
  principal?: Principal;
}

export function UsersScreen({ principal }: UsersScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const perms = principal?.permissions ?? [];
  const canCreate = !principal || perms.includes("user.create");
  const canUpdate = !principal || perms.includes("user.update");
  const canDelete = !principal || perms.includes("user.delete");
  const canAssignRoles = !principal || perms.includes("role.assign");

  const [tab, setTab] = useState<"users" | "roles">("users");
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");

  // Add/Edit user modal
  const [userModal, setUserModal] = useState<{ open: boolean; editing: TenantUser | null }>({
    open: false,
    editing: null,
  });
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPhone, setUPhone] = useState("");
  const [uRole, setURole] = useState("");

  // Reset password modal
  const [resetUser, setResetUser] = useState<TenantUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetResult, setResetResult] = useState<string | null>(null);

  // Add/Edit role modal
  const [roleModal, setRoleModal] = useState<{ open: boolean; editing: Role | null }>({
    open: false,
    editing: null,
  });
  const [rName, setRName] = useState("");
  const [rDesc, setRDesc] = useState("");
  const [rPerms, setRPerms] = useState<Set<string>>(new Set());

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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

  const openAddUser = () => {
    setUName("");
    setUEmail("");
    setUPhone("");
    setURole(roles[0]?.code ?? "FLAT_OWNER");
    setFormError(null);
    setUserModal({ open: true, editing: null });
  };

  const openEditUser = (u: TenantUser) => {
    setUName(u.full_name);
    setUEmail(u.email);
    setUPhone(u.phone ?? "");
    setURole(u.roles?.[0] ?? "");
    setFormError(null);
    setUserModal({ open: true, editing: u });
  };

  const saveUser = async () => {
    const editing = userModal.editing;
    if (!uName.trim() || (!editing && !uEmail.trim())) {
      setFormError("Full name and email are required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        if (canUpdate) {
          await api.patch(`/users/${editing.id}`, {
            full_name: uName.trim(),
            phone: uPhone.trim() || null,
          });
        }
        if (canAssignRoles && uRole && uRole !== editing.roles?.[0]) {
          await api.put(`/users/${editing.id}/roles`, { role_codes: [uRole] });
        }
      } else {
        await api.post("/users", {
          full_name: uName.trim(),
          email: uEmail.trim().toLowerCase(),
          phone: uPhone.trim() || null,
          role_codes: uRole ? [uRole] : ["FLAT_OWNER"],
        });
      }
      setUserModal({ open: false, editing: null });
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save user.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteUser = (u: TenantUser) => {
    Alert.alert(`Delete ${u.full_name}?`, "Their access will be removed immediately.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/users/${u.id}`);
              await load(true);
            } catch (e) {
              Alert.alert("Could not delete", e instanceof ApiError ? e.message : "Request failed.");
            }
          })();
        },
      },
    ]);
  };

  const handleDirectPasswordReset = async () => {
    if (!resetUser) return;
    if (newPassword.length < 8) {
      setFormError("Password must be at least 8 characters.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await api.post(`/users/${resetUser.id}/reset-password`, { password: newPassword });
      setNewPassword("");
      setResetResult(`Password updated for ${resetUser.email}.`);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not reset password.");
    } finally {
      setSaving(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!resetUser) return;
    setSaving(true);
    setFormError(null);
    try {
      const res = await api.post<{ email_sent: boolean; setup_url?: string | null }>(
        `/users/${resetUser.id}/reset-password`,
        { send_email: true },
      );
      setResetResult(
        res.email_sent
          ? `Reset link sent to ${resetUser.email}.`
          : `SMTP not configured. Setup link:\n${res.setup_url ?? "—"}`,
      );
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not send reset link.");
    } finally {
      setSaving(false);
    }
  };

  const openAddRole = () => {
    setRName("");
    setRDesc("");
    setRPerms(new Set());
    setFormError(null);
    setRoleModal({ open: true, editing: null });
  };

  const openEditRole = (role: Role) => {
    setRName(role.name || formatRole(role.code));
    setRDesc(role.description ?? "");
    setRPerms(new Set(role.permissions ?? []));
    setFormError(null);
    setRoleModal({ open: true, editing: role });
  };

  const togglePerm = (code: string) => {
    setRPerms((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const saveRole = async () => {
    const editing = roleModal.editing;
    if (!rName.trim()) {
      setFormError("Role name is required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await api.put(`/roles/${editing.id}`, {
          name: rName.trim(),
          description: rDesc.trim() || null,
          permissions: Array.from(rPerms),
        });
      } else {
        await api.post("/roles", {
          code: toRoleCode(rName),
          name: rName.trim(),
          description: rDesc.trim() || null,
          permissions: Array.from(rPerms),
        });
      }
      setRoleModal({ open: false, editing: null });
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save role.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteRole = (role: Role) => {
    Alert.alert(`Delete role "${role.name || role.code}"?`, "This action cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/roles/${role.id}`);
              await load(true);
            } catch (e) {
              Alert.alert("Could not delete", e instanceof ApiError ? e.message : "Request failed.");
            }
          })();
        },
      },
    ]);
  };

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
          {canCreate ? (
            <Pressable style={styles.addBtn} onPress={openAddUser}>
              <Ionicons name="person-add-outline" size={16} color={theme.primaryForeground} />
              <Text style={styles.addBtnText}>Add Member</Text>
            </Pressable>
          ) : null}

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

                <View style={styles.cardBottom}>
                  <View style={styles.badgeRow}>
                    {(user.roles ?? []).map((r) => (
                      <View key={r} style={styles.roleTag}>
                        <Text style={styles.roleTagText}>{formatRole(r)}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={{ flexDirection: "row", gap: 4 }}>
                    {canUpdate || canAssignRoles ? (
                      <Pressable style={styles.iconBtn} onPress={() => openEditUser(user)}>
                        <Ionicons name="create-outline" size={18} color={theme.textMuted} />
                      </Pressable>
                    ) : null}
                    {canUpdate ? (
                      <Pressable
                        style={styles.iconBtn}
                        onPress={() => {
                          setResetUser(user);
                          setNewPassword("");
                          setResetResult(null);
                          setFormError(null);
                        }}
                      >
                        <Ionicons name="key-outline" size={17} color={theme.primary} />
                      </Pressable>
                    ) : null}
                    {canDelete ? (
                      <Pressable style={styles.iconBtn} onPress={() => confirmDeleteUser(user)}>
                        <Ionicons name="trash-outline" size={17} color={theme.danger} />
                      </Pressable>
                    ) : null}
                  </View>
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
          {canAssignRoles ? (
            <Pressable style={styles.addBtn} onPress={openAddRole}>
              <Ionicons name="shield-outline" size={16} color={theme.primaryForeground} />
              <Text style={styles.addBtnText}>Create Custom Role</Text>
            </Pressable>
          ) : null}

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
                  ) : canAssignRoles ? (
                    <View style={{ flexDirection: "row", gap: 4 }}>
                      <Pressable style={styles.iconBtn} onPress={() => openEditRole(role)}>
                        <Ionicons name="create-outline" size={18} color={theme.textMuted} />
                      </Pressable>
                      <Pressable style={styles.iconBtn} onPress={() => confirmDeleteRole(role)}>
                        <Ionicons name="trash-outline" size={17} color={theme.danger} />
                      </Pressable>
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

      {/* Add/Edit User Modal */}
      <Modal visible={userModal.open} transparent animationType="slide" onRequestClose={() => setUserModal({ open: false, editing: null })}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {userModal.editing ? "Edit Member" : "Add Member"}
              </Text>
              <Pressable onPress={() => setUserModal({ open: false, editing: null })}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}
            <Text style={styles.label}>Full Name *</Text>
            <TextInput style={styles.input} value={uName} onChangeText={setUName} placeholder="Rahul Sharma" placeholderTextColor={theme.textMuted} />
            {!userModal.editing ? (
              <>
                <Text style={styles.label}>Email *</Text>
                <TextInput
                  style={styles.input}
                  value={uEmail}
                  onChangeText={setUEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="rahul@society.in"
                  placeholderTextColor={theme.textMuted}
                />
              </>
            ) : null}
            <Text style={styles.label}>Phone</Text>
            <TextInput style={styles.input} value={uPhone} onChangeText={setUPhone} keyboardType="phone-pad" placeholder="+91…" placeholderTextColor={theme.textMuted} />
            {canAssignRoles ? (
              <>
                <Text style={styles.label}>Role</Text>
                <View style={styles.wrapRow}>
                  {roles.map((r) => (
                    <Pressable key={r.code} style={[styles.chip, uRole === r.code && styles.chipActive]} onPress={() => setURole(r.code)}>
                      <Text style={[styles.chipText, uRole === r.code && styles.chipTextActive]}>
                        {r.name || formatRole(r.code)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setUserModal({ open: false, editing: null })}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void saveUser()}>
                <Text style={styles.saveText}>{saving ? "Saving…" : userModal.editing ? "Save" : "Add Member"}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Reset Password Modal */}
      <Modal visible={resetUser !== null} transparent animationType="slide" onRequestClose={() => setResetUser(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Reset Password</Text>
              <Pressable onPress={() => setResetUser(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.meta}>{resetUser?.full_name} · {resetUser?.email}</Text>
            {formError ? <Text style={[styles.formError, { marginTop: 8 }]}>{formError}</Text> : null}
            {resetResult ? (
              <Text style={styles.successBox} selectable>{resetResult}</Text>
            ) : null}
            <Text style={styles.label}>Set New Password (min 8 chars)</Text>
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="New password"
              placeholderTextColor={theme.textMuted}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} disabled={saving} onPress={() => void handleSendResetEmail()}>
                <Text style={styles.cancelText}>Send Link</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void handleDirectPasswordReset()}>
                <Text style={styles.saveText}>{saving ? "Saving…" : "Update"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Create/Edit Custom Role Modal */}
      <Modal visible={roleModal.open} transparent animationType="slide" onRequestClose={() => setRoleModal({ open: false, editing: null })}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {roleModal.editing ? "Edit Role" : "Create Custom Role"}
              </Text>
              <Pressable onPress={() => setRoleModal({ open: false, editing: null })}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}
            <Text style={styles.label}>Role Name *</Text>
            <TextInput style={styles.input} value={rName} onChangeText={setRName} placeholder="e.g. Accountant" placeholderTextColor={theme.textMuted} />
            <Text style={styles.label}>Description</Text>
            <TextInput style={styles.input} value={rDesc} onChangeText={setRDesc} placeholder="Optional summary" placeholderTextColor={theme.textMuted} />
            <Text style={styles.label}>Screen Permissions ({rPerms.size})</Text>
            <View style={styles.wrapRow}>
              {SCREEN_PERMISSIONS.map((sp) => {
                const active = rPerms.has(sp.key);
                return (
                  <Pressable key={sp.key} style={[styles.chip, active && styles.chipActive]} onPress={() => togglePerm(sp.key)}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{sp.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setRoleModal({ open: false, editing: null })}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void saveRole()}>
                <Text style={styles.saveText}>{saving ? "Saving…" : roleModal.editing ? "Save" : "Create Role"}</Text>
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
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    segmentWrap: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: theme.background },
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
    addBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingVertical: 10,
      marginBottom: 12,
    },
    addBtnText: { fontSize: 13, fontWeight: "700", color: theme.primaryForeground },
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
    wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4, marginBottom: 8 },
    chip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    chipActive: { borderColor: theme.primary, backgroundColor: theme.primarySubtle },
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
    cardBottom: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 10,
      gap: 8,
    },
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
    badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, flex: 1 },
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
    iconBtn: { padding: 6 },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalScroll: { maxHeight: "88%" },
    modalCard: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 20,
      paddingBottom: 34,
    },
    modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    input: {
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 14,
      color: theme.text,
    },
    formError: {
      fontSize: 12,
      color: theme.danger,
      backgroundColor: theme.dangerSubtle,
      padding: 8,
      borderRadius: 6,
      marginBottom: 6,
    },
    successBox: {
      fontSize: 12,
      color: theme.success,
      backgroundColor: theme.successSubtle,
      padding: 8,
      borderRadius: 6,
      marginTop: 8,
    },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
    cancelBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: Math.max(8, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: "center",
    },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.primary,
      alignItems: "center",
    },
    saveText: { fontSize: 14, fontWeight: "700", color: theme.primaryForeground },
  });
