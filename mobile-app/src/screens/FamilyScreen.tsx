import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  ComplaintDetailModal,
  RaiseComplaintModal,
  displayComplaintStatusLabel,
  formatComplaintPlace,
} from "../components/ComplaintModals";
import { api, ApiError, resolveMediaUrl } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type {
  Complaint,
  FamilyAccessLevel,
  FamilyMember,
  FamilyRelationship,
  Page,
  Resident,
  VaccinationListResponse,
  VaccinationRecord,
} from "../types";

const RELATIONSHIPS: { value: FamilyRelationship; label: string }[] = [
  { value: "SPOUSE", label: "Spouse" },
  { value: "FATHER", label: "Father" },
  { value: "MOTHER", label: "Mother" },
  { value: "SON", label: "Son" },
  { value: "DAUGHTER", label: "Daughter" },
  { value: "BROTHER", label: "Brother" },
  { value: "SISTER", label: "Sister" },
  { value: "GRANDPARENT", label: "Grandparent" },
  { value: "GRANDCHILD", label: "Grandchild" },
  { value: "OTHER", label: "Other" },
];

const ACCESS_TIERS: { value: Exclude<FamilyAccessLevel, "NONE">; label: string; hint: string }[] = [
  { value: "CO_ADMIN", label: "Co-admin", hint: "Full flat control including household" },
  { value: "MEMBER", label: "Member", hint: "View bills, meters, visitors" },
  { value: "CHILD", label: "Restricted", hint: "Notices, visitors, amenities only" },
];

function relLabel(v: FamilyRelationship): string {
  return RELATIONSHIPS.find((r) => r.value === v)?.label ?? v;
}

function accessLabel(v: FamilyAccessLevel): string {
  return ACCESS_TIERS.find((a) => a.value === v)?.label ?? "No app access";
}

export function FamilyScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [resident, setResident] = useState<Resident | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [raiseComplaintOpen, setRaiseComplaintOpen] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add/Edit member modal
  const [formModal, setFormModal] = useState<{ open: boolean; editing: FamilyMember | null }>({
    open: false,
    editing: null,
  });
  const [fullName, setFullName] = useState("");
  const [relationship, setRelationship] = useState<FamilyRelationship>("SPOUSE");
  const [dob, setDob] = useState("");
  const [phone, setPhone] = useState("");

  // Grant access modal
  const [accessTarget, setAccessTarget] = useState<FamilyMember | null>(null);
  const [accessEmail, setAccessEmail] = useState("");
  const [accessTier, setAccessTier] = useState<Exclude<FamilyAccessLevel, "NONE">>("MEMBER");

  // Vaccinations modal
  const [vacMember, setVacMember] = useState<FamilyMember | null>(null);
  const [vacData, setVacData] = useState<VaccinationListResponse | null>(null);
  const [vacLoading, setVacLoading] = useState(false);
  const [vacFormOpen, setVacFormOpen] = useState(false);
  const [vacEditing, setVacEditing] = useState<VaccinationRecord | null>(null);
  const [vacName, setVacName] = useState("");
  const [vacDose, setVacDose] = useState("");
  const [vacDue, setVacDue] = useState("");
  const [vacGiven, setVacGiven] = useState("");
  const [vacProvider, setVacProvider] = useState("");
  const [vacBatch, setVacBatch] = useState("");
  const [vacNotes, setVacNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const page = await api.get<Page<Resident>>("/residents", { limit: 50 });
      const items = Array.isArray(page) ? page : page?.items ?? [];
      const primary = items.find((r) => r.is_primary) ?? items[0] ?? null;
      setResident(primary);
      if (primary) {
        const [fam, cPage] = await Promise.all([
          api.get<FamilyMember[]>(`/residents/${primary.id}/family`),
          api
            .get<Page<Complaint>>("/complaints", { flat_id: primary.flat_id, limit: 20 })
            .catch(() => null),
        ]);
        setMembers(Array.isArray(fam) ? fam : []);
        setComplaints(cPage?.items ?? []);
      } else {
        setMembers([]);
        setComplaints([]);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load your household.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadVaccinations = useCallback(async (memberId: string) => {
    setVacLoading(true);
    setFormError(null);
    try {
      const res = await api.get<VaccinationListResponse>(
        `/family-members/${memberId}/vaccinations`,
      );
      setVacData(res);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not load vaccinations.");
    } finally {
      setVacLoading(false);
    }
  }, []);

  const openVaccinations = (m: FamilyMember) => {
    setVacMember(m);
    setVacFormOpen(false);
    setVacEditing(null);
    setFormError(null);
    void loadVaccinations(m.id);
  };

  const openAddVac = () => {
    setVacEditing(null);
    setVacName("");
    setVacDose("");
    setVacDue(new Date().toISOString().slice(0, 10));
    setVacGiven("");
    setVacProvider("");
    setVacBatch("");
    setVacNotes("");
    setFormError(null);
    setVacFormOpen(true);
  };

  const openEditVac = (r: VaccinationRecord) => {
    setVacEditing(r);
    setVacName(r.vaccine_name);
    setVacDose(r.dose_label ?? "");
    setVacDue(r.due_date);
    setVacGiven(r.administered_date ?? "");
    setVacProvider(r.provider_name ?? "");
    setVacBatch(r.batch_number ?? "");
    setVacNotes(r.notes ?? "");
    setFormError(null);
    setVacFormOpen(true);
  };

  const saveVaccination = async () => {
    if (!vacMember) return;
    if (!vacName.trim() || !vacDue.trim()) {
      setFormError("Vaccine name and due date are required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        vaccine_name: vacName.trim(),
        dose_label: vacDose.trim() || null,
        due_date: vacDue.trim(),
        administered_date: vacGiven.trim() || null,
        provider_name: vacProvider.trim() || null,
        batch_number: vacBatch.trim() || null,
        notes: vacNotes.trim() || null,
      };
      if (vacEditing) {
        await api.patch(`/family-members/${vacMember.id}/vaccinations/${vacEditing.id}`, payload);
      } else {
        await api.post(`/family-members/${vacMember.id}/vaccinations`, payload);
      }
      setVacFormOpen(false);
      setVacEditing(null);
      await loadVaccinations(vacMember.id);
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save vaccination.");
    } finally {
      setSaving(false);
    }
  };

  const markVacDone = async (r: VaccinationRecord) => {
    if (!vacMember) return;
    setSaving(true);
    try {
      await api.patch(`/family-members/${vacMember.id}/vaccinations/${r.id}`, {
        administered_date: new Date().toISOString().slice(0, 10),
      });
      await loadVaccinations(vacMember.id);
      await load(true);
    } catch (e) {
      Alert.alert("Update failed", e instanceof ApiError ? e.message : "Request failed.");
    } finally {
      setSaving(false);
    }
  };

  const deleteVac = (r: VaccinationRecord) => {
    if (!vacMember) return;
    Alert.alert(`Delete ${r.vaccine_name}?`, "Remove this vaccination record.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/family-members/${vacMember.id}/vaccinations/${r.id}`);
              await loadVaccinations(vacMember.id);
              await load(true);
            } catch (e) {
              Alert.alert("Delete failed", e instanceof ApiError ? e.message : "Request failed.");
            }
          })();
        },
      },
    ]);
  };

  const seedSchedule = async () => {
    if (!vacMember) return;
    setSaving(true);
    setFormError(null);
    try {
      const res = await api.post<VaccinationListResponse>(
        `/family-members/${vacMember.id}/vaccinations/seed-schedule`,
      );
      setVacData(res);
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not load schedule.");
    } finally {
      setSaving(false);
    }
  };

  const openAdd = () => {
    setFullName("");
    setRelationship("SPOUSE");
    setDob("");
    setPhone("");
    setFormError(null);
    setFormModal({ open: true, editing: null });
  };

  const openEdit = (m: FamilyMember) => {
    setFullName(m.full_name);
    setRelationship(m.relationship_to_resident);
    setDob(m.date_of_birth ?? "");
    setPhone(m.phone ?? "");
    setFormError(null);
    setFormModal({ open: true, editing: m });
  };

  const saveMember = async () => {
    if (!resident) return;
    if (fullName.trim().length < 2) {
      setFormError("Enter the member's full name.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const editing = formModal.editing;
    try {
      const payload = {
        full_name: fullName.trim(),
        relationship_to_resident: relationship,
        date_of_birth: dob.trim() || null,
        phone: phone.trim() || null,
      };
      if (editing) {
        await api.patch(`/family-members/${editing.id}`, payload);
      } else {
        await api.post("/family-members", {
          resident_id: resident.id,
          ...payload,
        });
      }
      setFormModal({ open: false, editing: null });
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save family member.");
    } finally {
      setSaving(false);
    }
  };

  const confirmRemove = (m: FamilyMember) => {
    Alert.alert(`Remove ${m.full_name}?`, "They will be removed from your household roster.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/family-members/${m.id}`);
              await load(true);
            } catch (e) {
              Alert.alert("Remove failed", e instanceof ApiError ? e.message : "Request failed.");
            }
          })();
        },
      },
    ]);
  };

  const openGrantAccess = (m: FamilyMember) => {
    setAccessTarget(m);
    setAccessEmail(m.email ?? "");
    setAccessTier(m.access_level !== "NONE" ? m.access_level : "MEMBER");
    setFormError(null);
  };

  const saveAccess = async () => {
    if (!accessTarget) return;
    if (!accessEmail.trim()) {
      setFormError("Enter an email address to grant login access.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await api.post(`/family-members/${accessTarget.id}/access`, {
        email: accessEmail.trim().toLowerCase(),
        access_level: accessTier,
      });
      setAccessTarget(null);
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not grant access.");
    } finally {
      setSaving(false);
    }
  };

  const confirmRevoke = (m: FamilyMember) => {
    Alert.alert(`Revoke access for ${m.full_name}?`, "They will stay on the roster without a login.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Revoke",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/family-members/${m.id}/access`);
              await load(true);
            } catch (e) {
              Alert.alert("Revoke failed", e instanceof ApiError ? e.message : "Request failed.");
            }
          })();
        },
      },
    ]);
  };

  const vacStatusStyle = (status: string) => {
    if (status === "OVERDUE") return { bg: theme.dangerSubtle, color: theme.danger };
    if (status === "DUE_SOON") return { bg: theme.warningSubtle, color: theme.warning };
    if (status === "COMPLETED") return { bg: theme.successSubtle, color: theme.success };
    return { bg: theme.infoSubtle, color: theme.info };
  };

  return (
    <View style={styles.flex}>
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
        ) : error ? (
          <Text style={styles.errorBox}>{error}</Text>
        ) : !resident ? (
          <View style={styles.empty}>
            <Ionicons name="people-circle-outline" size={38} color={theme.textMuted} />
            <Text style={styles.emptyTitle}>No flat linked to your account</Text>
            <Text style={styles.emptyDesc}>
              Ask your society admin to link you as a resident before managing your household.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>
                Flat {resident.flat_number ?? "—"} Household
              </Text>
              <Text style={styles.meta}>
                Primary resident: {resident.full_name} · {members.length} family member(s)
              </Text>
            </View>

            <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
              <Pressable style={[styles.addBtn, { flex: 1, marginBottom: 0 }]} onPress={openAdd}>
                <Ionicons name="person-add-outline" size={16} color={theme.primaryForeground} />
                <Text style={styles.addBtnText}>Add Member</Text>
              </Pressable>
              <Pressable
                style={[styles.cameraActionBtn, { flex: 1 }]}
                onPress={() => setRaiseComplaintOpen(true)}
              >
                <Ionicons name="camera" size={16} color={theme.primary} />
                <Text style={[styles.addBtnText, { color: theme.primary }]}>Lodge Complaint</Text>
              </Pressable>
            </View>

            {members.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="people-outline" size={32} color={theme.textMuted} />
                <Text style={styles.emptyDesc}>No family members added yet.</Text>
              </View>
            ) : (
              members.map((m) => {
                const vs = m.vaccination_summary;
                return (
                  <View key={m.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.memberName}>{m.full_name}</Text>
                        <Text style={styles.meta}>
                          {relLabel(m.relationship_to_resident)}
                          {m.date_of_birth ? ` · DOB ${m.date_of_birth}` : ""}
                          {m.phone ? ` · ${m.phone}` : ""}
                        </Text>
                        {m.email ? <Text style={styles.mono}>{m.email}</Text> : null}
                      </View>
                      <View
                        style={[
                          styles.accessBadge,
                          {
                            backgroundColor:
                              m.access_level === "CO_ADMIN"
                                ? theme.successSubtle
                                : m.access_level === "MEMBER"
                                  ? theme.infoSubtle
                                  : m.access_level === "CHILD"
                                    ? theme.warningSubtle
                                    : theme.surfaceAlt,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.accessText,
                            {
                              color:
                                m.access_level === "CO_ADMIN"
                                  ? theme.success
                                  : m.access_level === "MEMBER"
                                    ? theme.info
                                    : m.access_level === "CHILD"
                                      ? theme.warning
                                      : theme.textMuted,
                            },
                          ]}
                        >
                          {accessLabel(m.access_level)}
                        </Text>
                      </View>
                    </View>

                    {m.is_infant ? (
                      <View style={styles.infantRow}>
                        <View style={[styles.accessBadge, { backgroundColor: theme.infoSubtle }]}>
                          <Text style={[styles.accessText, { color: theme.info }]}>
                            Infant (&lt;5 yrs)
                          </Text>
                        </View>
                        {vs && vs.overdue > 0 ? (
                          <View style={[styles.accessBadge, { backgroundColor: theme.dangerSubtle }]}>
                            <Text style={[styles.accessText, { color: theme.danger }]}>
                              {vs.overdue} Overdue
                            </Text>
                          </View>
                        ) : vs && vs.due_soon > 0 ? (
                          <View style={[styles.accessBadge, { backgroundColor: theme.warningSubtle }]}>
                            <Text style={[styles.accessText, { color: theme.warning }]}>
                              {vs.due_soon} Due Soon
                            </Text>
                          </View>
                        ) : vs && vs.total > 0 ? (
                          <View style={[styles.accessBadge, { backgroundColor: theme.successSubtle }]}>
                            <Text style={[styles.accessText, { color: theme.success }]}>
                              Up to date
                            </Text>
                          </View>
                        ) : (
                          <View style={[styles.accessBadge, { backgroundColor: theme.surfaceAlt }]}>
                            <Text style={[styles.accessText, { color: theme.textMuted }]}>
                              No vaccine records
                            </Text>
                          </View>
                        )}
                      </View>
                    ) : null}

                    <View style={styles.actionsRow}>
                      <Pressable style={styles.smallBtn} onPress={() => openEdit(m)}>
                        <Ionicons name="create-outline" size={14} color={theme.text} />
                        <Text style={styles.smallBtnText}>Edit</Text>
                      </Pressable>
                      {m.is_infant || (vs?.total ?? 0) > 0 ? (
                        <Pressable style={styles.vacBtn} onPress={() => openVaccinations(m)}>
                          <Ionicons name="medkit-outline" size={14} color={theme.info} />
                          <Text style={[styles.smallPrimaryText, { color: theme.info }]}>
                            Vaccines
                          </Text>
                        </Pressable>
                      ) : null}
                      <Pressable style={styles.smallPrimaryBtn} onPress={() => openGrantAccess(m)}>
                        <Ionicons name="key-outline" size={14} color={theme.primary} />
                        <Text style={styles.smallPrimaryText}>
                          {m.has_login ? "Role" : "Login"}
                        </Text>
                      </Pressable>
                      {m.has_login ? (
                        <Pressable style={styles.iconBtn} onPress={() => confirmRevoke(m)}>
                          <Ionicons name="shield-outline" size={17} color={theme.warning} />
                        </Pressable>
                      ) : null}
                      <Pressable style={styles.iconBtn} onPress={() => confirmRemove(m)}>
                        <Ionicons name="trash-outline" size={17} color={theme.danger} />
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}

            {/* Flat Complaints Section */}
            <View style={styles.complaintsSection}>
              <View style={styles.rowBetween}>
                <Text style={styles.summaryTitle}>Flat Complaints ({complaints.length})</Text>
                <Pressable
                  style={styles.smallPrimaryBtn}
                  onPress={() => setRaiseComplaintOpen(true)}
                >
                  <Ionicons name="camera-outline" size={14} color={theme.primary} />
                  <Text style={styles.smallPrimaryText}>New</Text>
                </Pressable>
              </View>
              <Text style={[styles.meta, { marginBottom: 10 }]}>
                Complaints lodged by your household are visible here and to Maintenance.
              </Text>
              {complaints.length === 0 ? (
                <Text style={styles.emptyDesc}>No complaints raised for this flat yet.</Text>
              ) : (
                complaints.map((c) => {
                  const thumbUri = resolveMediaUrl(c.photo_url);
                  const closed = c.status === "RESOLVED" || c.status === "CLOSED";
                  return (
                    <Pressable
                      key={c.id}
                      style={styles.complaintRow}
                      onPress={() => setSelectedComplaint(c)}
                    >
                      {thumbUri ? (
                        <Image
                          source={{ uri: thumbUri }}
                          style={styles.complaintThumb}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={styles.complaintIconBox}>
                          <Ionicons
                            name="chatbox-ellipses-outline"
                            size={18}
                            color={theme.primary}
                          />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {c.title}
                        </Text>
                        <Text style={styles.meta} numberOfLines={1}>
                          {c.description || "—"}
                        </Text>
                        <Text style={styles.mono}>{formatComplaintPlace(c)}</Text>
                      </View>
                      <View
                        style={[
                          styles.accessBadge,
                          {
                            backgroundColor: closed
                              ? theme.successSubtle
                              : c.is_overdue
                                ? theme.dangerSubtle
                                : theme.warningSubtle,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.accessText,
                            {
                              color: closed
                                ? theme.success
                                : c.is_overdue
                                  ? theme.danger
                                  : theme.warning,
                            },
                          ]}
                        >
                          {displayComplaintStatusLabel(c)}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        )}
      </ScrollView>

      <RaiseComplaintModal
        visible={raiseComplaintOpen}
        onClose={() => setRaiseComplaintOpen(false)}
        onSaved={() => {
          setRaiseComplaintOpen(false);
          void load(true);
        }}
      />
      <ComplaintDetailModal
        complaint={selectedComplaint}
        onClose={() => setSelectedComplaint(null)}
        onChanged={() => void load(true)}
      />

      {/* Add/Edit Member Modal */}
      <Modal
        visible={formModal.open}
        transparent
        animationType="slide"
        onRequestClose={() => setFormModal({ open: false, editing: null })}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>
                {formModal.editing ? "Edit Family Member" : "Add Family Member"}
              </Text>
              <Pressable onPress={() => setFormModal({ open: false, editing: null })}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.errorBox}>{formError}</Text> : null}

            <Text style={styles.label}>Full Name *</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="e.g. Aarav Sharma"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Relationship</Text>
            <View style={styles.wrapRow}>
              {RELATIONSHIPS.map((r) => (
                <Pressable
                  key={r.value}
                  style={[styles.chip, relationship === r.value && styles.chipActive]}
                  onPress={() => setRelationship(r.value)}
                >
                  <Text style={[styles.chipText, relationship === r.value && styles.chipTextActive]}>
                    {r.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Date of Birth (YYYY-MM-DD — enables infant vaccine tracker)</Text>
            <TextInput
              style={styles.input}
              value={dob}
              onChangeText={setDob}
              placeholder="2025-05-14"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Phone (10 digits, optional)</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="9876543210"
              placeholderTextColor={theme.textMuted}
            />

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setFormModal({ open: false, editing: null })}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                disabled={saving}
                onPress={() => void saveMember()}
              >
                <Text style={styles.saveText}>
                  {saving ? "Saving…" : formModal.editing ? "Save Changes" : "Add Member"}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Grant / Update Access Modal */}
      <Modal
        visible={accessTarget !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setAccessTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>App Access · {accessTarget?.full_name}</Text>
              <Pressable onPress={() => setAccessTarget(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.errorBox}>{formError}</Text> : null}

            <Text style={styles.label}>Email Address *</Text>
            <TextInput
              style={styles.input}
              value={accessEmail}
              onChangeText={setAccessEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="member@email.com"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.label}>Access Level</Text>
            <View style={{ gap: 8, marginTop: 4 }}>
              {ACCESS_TIERS.map((tier) => (
                <Pressable
                  key={tier.value}
                  style={[
                    styles.tierCard,
                    accessTier === tier.value && {
                      borderColor: theme.primary,
                      backgroundColor: theme.primarySubtle,
                    },
                  ]}
                  onPress={() => setAccessTier(tier.value)}
                >
                  <Text style={styles.memberName}>{tier.label}</Text>
                  <Text style={styles.meta}>{tier.hint}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setAccessTarget(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                disabled={saving}
                onPress={() => void saveAccess()}
              >
                <Text style={styles.saveText}>{saving ? "Saving…" : "Save Access"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Infant Vaccinations Modal */}
      <Modal
        visible={vacMember !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setVacMember(null)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Vaccinations · {vacMember?.full_name}</Text>
              <Pressable onPress={() => setVacMember(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.meta}>
              Manual tracking (ready for future govt API sync)
            </Text>

            {formError ? <Text style={styles.errorBox}>{formError}</Text> : null}

            {vacData?.summary ? (
              <View style={styles.vacStatsRow}>
                <VacStat label="Overdue" value={vacData.summary.overdue} color={theme.danger} styles={styles} />
                <VacStat label="Due Soon" value={vacData.summary.due_soon} color={theme.warning} styles={styles} />
                <VacStat label="Upcoming" value={vacData.summary.upcoming} color={theme.info} styles={styles} />
                <VacStat label="Done" value={vacData.summary.completed} color={theme.success} styles={styles} />
              </View>
            ) : null}

            {vacData?.summary.next_due_name && vacData.summary.next_due_date ? (
              <View style={styles.nextDueBox}>
                <Ionicons name="medkit" size={16} color={theme.primary} />
                <Text style={styles.nextDueText}>
                  Next due: {vacData.summary.next_due_name} ({vacData.summary.next_due_date})
                </Text>
              </View>
            ) : null}

            <View style={styles.actionsRow}>
              <Pressable style={[styles.smallPrimaryBtn, { flex: 1 }]} onPress={openAddVac}>
                <Ionicons name="add" size={16} color={theme.primary} />
                <Text style={styles.smallPrimaryText}>Add Manual Entry</Text>
              </Pressable>
              {vacMember?.date_of_birth ? (
                <Pressable
                  style={styles.smallBtn}
                  disabled={saving}
                  onPress={() => void seedSchedule()}
                >
                  <Text style={styles.smallBtnText}>Load India Schedule</Text>
                </Pressable>
              ) : null}
            </View>

            {vacFormOpen ? (
              <View style={styles.vacFormCard}>
                <Text style={styles.label}>Vaccine Name *</Text>
                <TextInput
                  style={styles.input}
                  value={vacName}
                  onChangeText={setVacName}
                  placeholder="e.g. Pentavalent-1"
                  placeholderTextColor={theme.textMuted}
                />
                <Text style={styles.label}>Dose / Age Label</Text>
                <TextInput
                  style={styles.input}
                  value={vacDose}
                  onChangeText={setVacDose}
                  placeholder="e.g. 6 Weeks"
                  placeholderTextColor={theme.textMuted}
                />
                <Text style={styles.label}>Due Date (YYYY-MM-DD) *</Text>
                <TextInput style={styles.input} value={vacDue} onChangeText={setVacDue} />
                <Text style={styles.label}>Given Date (leave empty if pending)</Text>
                <TextInput
                  style={styles.input}
                  value={vacGiven}
                  onChangeText={setVacGiven}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.textMuted}
                />
                <Text style={styles.label}>Clinic / Doctor</Text>
                <TextInput style={styles.input} value={vacProvider} onChangeText={setVacProvider} />
                <Text style={styles.label}>Batch Number</Text>
                <TextInput style={styles.input} value={vacBatch} onChangeText={setVacBatch} />
                <Text style={styles.label}>Notes</Text>
                <TextInput style={styles.input} value={vacNotes} onChangeText={setVacNotes} />
                <View style={styles.modalActions}>
                  <Pressable style={styles.cancelBtn} onPress={() => setVacFormOpen(false)}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                    disabled={saving}
                    onPress={() => void saveVaccination()}
                  >
                    <Text style={styles.saveText}>{vacEditing ? "Update" : "Add"}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {vacLoading ? (
              <ActivityIndicator size="large" color={theme.primary} style={{ marginVertical: 20 }} />
            ) : (vacData?.items.length ?? 0) === 0 ? (
              <Text style={[styles.emptyDesc, { marginVertical: 20 }]}>
                No vaccination entries yet.
              </Text>
            ) : (
              <View style={{ marginTop: 12, gap: 8 }}>
                {vacData?.items.map((r) => {
                  const st = vacStatusStyle(r.status);
                  return (
                    <View key={r.id} style={styles.vacItemCard}>
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.memberName}>
                            {r.vaccine_name}
                            {r.dose_label ? ` · ${r.dose_label}` : ""}
                          </Text>
                          <Text style={styles.meta}>
                            Due: {r.due_date}
                            {r.administered_date ? ` · Given: ${r.administered_date}` : ""}
                          </Text>
                          {r.provider_name ? <Text style={styles.meta}>{r.provider_name}</Text> : null}
                        </View>
                        <View style={[styles.accessBadge, { backgroundColor: st.bg }]}>
                          <Text style={[styles.accessText, { color: st.color }]}>{r.status}</Text>
                        </View>
                      </View>
                      <View style={styles.actionsRow}>
                        {r.status !== "COMPLETED" ? (
                          <Pressable
                            style={[styles.smallBtn, { borderColor: theme.success }]}
                            onPress={() => void markVacDone(r)}
                          >
                            <Ionicons name="checkmark-circle-outline" size={14} color={theme.success} />
                            <Text style={[styles.smallBtnText, { color: theme.success }]}>
                              Mark Done
                            </Text>
                          </Pressable>
                        ) : null}
                        <Pressable style={styles.smallBtn} onPress={() => openEditVac(r)}>
                          <Ionicons name="create-outline" size={14} color={theme.text} />
                          <Text style={styles.smallBtnText}>Edit</Text>
                        </Pressable>
                        <Pressable style={styles.iconBtn} onPress={() => deleteVac(r)}>
                          <Ionicons name="trash-outline" size={16} color={theme.danger} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function VacStat({
  label,
  value,
  color,
  styles,
}: {
  label: string;
  value: number;
  color: string;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={styles.vacStatBox}>
      <Text style={[styles.vacStatVal, { color }]}>{value}</Text>
      <Text style={styles.vacStatLbl}>{label}</Text>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    summaryCard: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 12,
    },
    summaryTitle: { fontSize: 16, fontWeight: "700", color: theme.text },
    addBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingVertical: 11,
      marginBottom: 14,
    },
    addBtnText: { fontSize: 13, fontWeight: "700", color: theme.primaryForeground },
    cameraActionBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primarySubtle,
      borderWidth: 1,
      borderColor: theme.primary,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingVertical: 11,
    },
    complaintsSection: {
      marginTop: 14,
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
    },
    complaintRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    complaintThumb: { width: 46, height: 46, borderRadius: 8, backgroundColor: theme.surfaceAlt },
    complaintIconBox: {
      width: 46,
      height: 46,
      borderRadius: 8,
      backgroundColor: theme.primarySubtle,
      alignItems: "center",
      justifyContent: "center",
    },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    infantRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
    memberName: { fontSize: 14, fontWeight: "700", color: theme.text },
    meta: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
    mono: { fontFamily: "monospace", fontSize: 11, color: theme.textMuted, marginTop: 2 },
    accessBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    accessText: { fontSize: 10, fontWeight: "700" },
    actionsRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 10 },
    smallBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surfaceAlt,
    },
    smallBtnText: { fontSize: 12, fontWeight: "600", color: theme.text },
    vacBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: theme.infoSubtle,
    },
    smallPrimaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: theme.primarySubtle,
    },
    smallPrimaryText: { fontSize: 12, fontWeight: "700", color: theme.primary },
    iconBtn: { padding: 6 },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
    emptyDesc: { fontSize: 13, color: theme.textMuted, textAlign: "center" },
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 8, borderRadius: 6, marginVertical: 6 },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalScroll: { maxHeight: "92%" },
    modalCard: { backgroundColor: theme.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 34 },
    modalTitle: { fontSize: 17, fontWeight: "700", color: theme.text, flex: 1 },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    input: { backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: theme.text },
    wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
    chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface },
    chipActive: { borderColor: theme.primary, backgroundColor: theme.primarySubtle },
    chipText: { fontSize: 11, color: theme.textMuted },
    chipTextActive: { color: theme.primary, fontWeight: "700" },
    tierCard: { borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 10, backgroundColor: theme.background },
    vacStatsRow: { flexDirection: "row", gap: 6, marginTop: 12 },
    vacStatBox: { flex: 1, backgroundColor: theme.background, borderRadius: 8, paddingVertical: 8, alignItems: "center", borderWidth: 1, borderColor: theme.border },
    vacStatVal: { fontSize: 16, fontWeight: "700" },
    vacStatLbl: { fontSize: 10, color: theme.textMuted, fontWeight: "600" },
    nextDueBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: theme.primarySubtle, padding: 10, borderRadius: 8, marginTop: 10 },
    nextDueText: { fontSize: 12, fontWeight: "600", color: theme.text, flex: 1 },
    vacFormCard: { marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border },
    vacItemCard: { padding: 12, borderRadius: 10, backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, backgroundColor: theme.primary, alignItems: "center" },
    saveText: { fontSize: 14, fontWeight: "700", color: theme.primaryForeground },
  });
