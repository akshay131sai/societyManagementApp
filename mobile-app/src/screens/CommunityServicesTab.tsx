import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GLASS_TAB_BAR_CLEARANCE } from "../components/GlassTabBar";
import { toastError, toastSuccess, toastWarning } from "../services/toast";
import { ApiError, api } from "../services/api";
import type { MeResponse } from "../types";

const THEME = {
  bg: "#F5F3FF",
  surface: "#FFFFFF",
  surfaceAlt: "#F3F4F6",
  primary: "#4F46E5",
  primarySubtle: "#EEF2FF",
  text: "#1E1B4B",
  textMuted: "#6B7280",
  border: "#E0E7FF",
  success: "#059669",
  successSubtle: "#D1FAE5",
  warning: "#D97706",
  warningSubtle: "#FEF3C7",
  danger: "#DC2626",
  dangerSubtle: "#FEE2E2",
};

const SERVICE_TYPES = [
  "Painting",
  "AC Servicing",
  "Water Purifier",
  "Deep Cleaning",
  "Pest Control",
  "Plumbing",
  "Electrical",
  "Other",
];

interface ServiceItem {
  id: string;
  title: string;
  service_type: string;
  description: string | null;
  avg_price: number;
  price_variance: number;
  finalized_price: number | null;
  max_slots: number;
  occupied_slots: number;
  slots_left: number;
  confirm_by_date: string;
  status: "OPEN" | "FINALIZED" | "CLOSED" | "CANCELLED";
  created_by_name: string;
  my_status: string | null;
  is_admin: boolean;
}

export function CommunityServicesTab({ me }: { me: MeResponse }) {
  const isAdmin = me.principal.roles.includes("SOCIETY_ADMIN");

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Admin Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [serviceType, setServiceType] = useState("AC Servicing");
  const [description, setDescription] = useState("");
  const [avgPrice, setAvgPrice] = useState("");
  const [variance, setVariance] = useState("");
  const [maxSlots, setMaxSlots] = useState("10");
  const [confirmBy, setConfirmBy] = useState("");
  const [saving, setSaving] = useState(false);

  // Admin Finalize modal
  const [finalizeTarget, setFinalizeTarget] = useState<ServiceItem | null>(null);
  const [finalPriceInput, setFinalPriceInput] = useState("");
  const [finalizing, setFinalizing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<ServiceItem[]>("/service-requests");
      setServices(res);
    } catch (e) {
      toastError("Could not load services", e instanceof ApiError ? e.message : "Try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    if (title.trim().length < 2) {
      toastWarning("Title required", "Enter a title for the service request.");
      return;
    }
    setSaving(true);
    try {
      await api.post("/service-requests", {
        title: title.trim(),
        service_type: serviceType,
        description: description.trim() || null,
        avg_price: Number(avgPrice || "0"),
        price_variance: Number(variance || "0"),
        max_slots: Number(maxSlots || "10"),
        confirm_by_date: confirmBy.trim(),
      });
      setCreateOpen(false);
      await load(true);
      toastSuccess("Created", "Upcoming service request added.");
    } catch (e) {
      toastError("Failed", e instanceof ApiError ? e.message : "Could not create service.");
    } finally {
      setSaving(false);
    }
  };

  const handleRequestSlot = async (svc: ServiceItem) => {
    try {
      await api.post(`/service-requests/${svc.id}/request`);
      toastSuccess("Slot requested!", `You've requested a slot for ${svc.title}.`);
      await load(true);
    } catch (e) {
      toastError("Request failed", e instanceof ApiError ? e.message : "Try again.");
    }
  };

  const handleRespond = async (
    svc: ServiceItem,
    action: "CONFIRM" | "CONTACT_ADMIN" | "CANCEL",
  ) => {
    try {
      await api.post(`/service-requests/${svc.id}/respond`, { action });
      if (action === "CONTACT_ADMIN") {
        toastSuccess("Admin notified", "The Society Admin has been notified that you want to discuss a better quote.");
      } else if (action === "CONFIRM") {
        toastSuccess("Confirmed!", `Your slot for ${svc.title} is confirmed.`);
      }
      await load(true);
    } catch (e) {
      toastError("Failed", e instanceof ApiError ? e.message : "Try again.");
    }
  };

  const handleFinalize = async () => {
    if (!finalizeTarget) return;
    const price = Number(finalPriceInput || "0");
    if (!Number.isFinite(price) || price < 0) {
      toastWarning("Invalid price", "Enter a valid finalized amount.");
      return;
    }
    setFinalizing(true);
    try {
      const res = await api.post<{ notified: number }>(
        `/service-requests/${finalizeTarget.id}/finalize`,
        { finalized_price: price },
      );
      setFinalizeTarget(null);
      await load(true);
      toastSuccess("Finalized!", `Notified ${res.notified} resident(s) with the final rate.`);
    } catch (e) {
      toastError("Failed", e instanceof ApiError ? e.message : "Try again.");
    } finally {
      setFinalizing(false);
    }
  };

  return (
    <View style={styles.flex}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Upcoming Services ({services.length})</Text>
        {isAdmin ? (
          <Pressable
            style={styles.addBtn}
            onPress={() => {
              setTitle("");
              setServiceType("AC Servicing");
              setDescription("");
              setAvgPrice("");
              setVariance("");
              setMaxSlots("10");
              setConfirmBy("");
              setCreateOpen(true);
            }}
          >
            <Ionicons name="add" size={17} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add Service</Text>
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={THEME.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        >
          {services.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="construct-outline" size={44} color={THEME.primary} />
              <Text style={styles.emptyTitle}>No upcoming services</Text>
              <Text style={styles.emptyHint}>
                {isAdmin
                  ? "Tap \"+ Add Service\" to schedule painting, AC servicing, or water purifier servicing."
                  : "Upcoming society service requests will appear here."}
              </Text>
            </View>
          ) : (
            services.map((s) => {
              const pct = s.max_slots > 0 ? Math.min(100, (s.occupied_slots / s.max_slots) * 100) : 0;
              return (
                <View key={s.id} style={styles.card}>
                  <View style={styles.head}>
                    <View style={styles.iconWrap}>
                      <Ionicons name="construct" size={18} color={THEME.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.title}>{s.title}</Text>
                      <Text style={styles.meta}>
                        {s.service_type} · Confirm by {s.confirm_by_date || "TBD"}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.badge,
                        s.status === "FINALIZED"
                          ? { backgroundColor: THEME.successSubtle }
                          : { backgroundColor: THEME.primarySubtle },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          { color: s.status === "FINALIZED" ? THEME.success : THEME.primary },
                        ]}
                      >
                        {s.status}
                      </Text>
                    </View>
                  </View>

                  {s.description ? <Text style={styles.desc}>{s.description}</Text> : null}

                  <Text style={styles.priceLine}>
                    {s.finalized_price !== null
                      ? `Finalized Rate: ₹${s.finalized_price.toLocaleString("en-IN")}`
                      : `Estimated Rate: ₹${s.avg_price.toLocaleString("en-IN")} (± ₹${s.price_variance.toLocaleString("en-IN")})`}
                  </Text>

                  {/* Slots indicator */}
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${pct}%`,
                          backgroundColor: s.slots_left === 0 ? THEME.danger : THEME.primary,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.slotText}>
                    {s.occupied_slots} / {s.max_slots} slots occupied ({s.slots_left} left)
                  </Text>

                  {/* Actions */}
                  <View style={styles.actionsRow}>
                    {s.status === "OPEN" ? (
                      s.my_status === "REQUESTED" ? (
                        <Pressable
                          style={[styles.btn, { backgroundColor: THEME.dangerSubtle }]}
                          onPress={() => void handleRespond(s, "CANCEL")}
                        >
                          <Text style={[styles.btnText, { color: THEME.danger }]}>Cancel Slot</Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          style={[styles.btn, { backgroundColor: THEME.primary }]}
                          disabled={s.slots_left === 0}
                          onPress={() => void handleRequestSlot(s)}
                        >
                          <Text style={[styles.btnText, { color: "#FFFFFF" }]}>
                            {s.slots_left === 0 ? "Full" : "Request Service"}
                          </Text>
                        </Pressable>
                      )
                    ) : (
                      <>
                        <Pressable
                          style={[styles.btn, { backgroundColor: THEME.success }]}
                          onPress={() => void handleRespond(s, "CONFIRM")}
                        >
                          <Text style={[styles.btnText, { color: "#FFFFFF" }]}>
                            {s.my_status === "CONFIRMED" ? "Confirmed ✓" : "Confirm Rate"}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[styles.btn, { backgroundColor: THEME.warningSubtle }]}
                          onPress={() => void handleRespond(s, "CONTACT_ADMIN")}
                        >
                          <Text style={[styles.btnText, { color: THEME.warning }]}>
                            Better Quote
                          </Text>
                        </Pressable>
                      </>
                    )}

                    {isAdmin && s.status === "OPEN" ? (
                      <Pressable
                        style={[styles.btn, { backgroundColor: THEME.success }]}
                        onPress={() => {
                          setFinalizeTarget(s);
                          setFinalPriceInput(String(s.avg_price));
                        }}
                      >
                        <Text style={[styles.btnText, { color: "#FFFFFF" }]}>Finalize Rate</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Admin Create Service Modal */}
      <Modal
        visible={createOpen}
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setCreateOpen(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalTitle}>Add Upcoming Service</Text>
            <Pressable onPress={() => void handleCreate()} disabled={saving}>
              <Text style={styles.saveText}>{saving ? "Saving…" : "Save"}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Title *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Society AC Servicing Drive"
              placeholderTextColor={THEME.textMuted}
            />

            <Text style={styles.label}>Service Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {SERVICE_TYPES.map((st) => (
                <Pressable
                  key={st}
                  onPress={() => setServiceType(st)}
                  style={[styles.chip, serviceType === st && styles.chipActive]}
                >
                  <Text style={[styles.chipText, serviceType === st && { color: "#FFFFFF" }]}>
                    {st}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Avg Price (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={avgPrice}
                  onChangeText={setAvgPrice}
                  keyboardType="numeric"
                  placeholder="600"
                  placeholderTextColor={THEME.textMuted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>± Variance (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={variance}
                  onChangeText={setVariance}
                  keyboardType="numeric"
                  placeholder="100"
                  placeholderTextColor={THEME.textMuted}
                />
              </View>
            </View>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Max Slots</Text>
                <TextInput
                  style={styles.input}
                  value={maxSlots}
                  onChangeText={setMaxSlots}
                  keyboardType="numeric"
                  placeholder="20"
                  placeholderTextColor={THEME.textMuted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Confirm Before</Text>
                <TextInput
                  style={styles.input}
                  value={confirmBy}
                  onChangeText={setConfirmBy}
                  placeholder="2027-01-05"
                  placeholderTextColor={THEME.textMuted}
                />
              </View>
            </View>

            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, { height: 80, textAlignVertical: "top", paddingTop: 10 }]}
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="What's included in this service?"
              placeholderTextColor={THEME.textMuted}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Admin Finalize Rate Modal */}
      <Modal
        visible={finalizeTarget !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setFinalizeTarget(null)}
      >
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text style={styles.modalTitle}>Finalize Rate</Text>
            <Text style={[styles.desc, { marginTop: 4 }]}>
              Enter the final negotiated price for &ldquo;{finalizeTarget?.title}&rdquo;. All residents will be notified to confirm or request a better quote.
            </Text>
            <TextInput
              style={[styles.input, { marginTop: 12 }]}
              value={finalPriceInput}
              onChangeText={setFinalPriceInput}
              keyboardType="numeric"
              placeholder="Final price (₹)"
              placeholderTextColor={THEME.textMuted}
            />
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
              <Pressable onPress={() => setFinalizeTarget(null)} style={{ padding: 8 }}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.addBtn, { paddingHorizontal: 16 }]}
                disabled={finalizing}
                onPress={() => void handleFinalize()}
              >
                <Text style={styles.addBtnText}>{finalizing ? "Sending…" : "Finalize & Notify"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: THEME.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  topTitle: { fontSize: 14, fontWeight: "800", color: THEME.text },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  addBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  content: { padding: 14, paddingBottom: GLASS_TAB_BAR_CLEARANCE, gap: 10 },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 14,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: THEME.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 15, fontWeight: "800", color: THEME.text },
  meta: { fontSize: 11, color: THEME.textMuted, marginTop: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 10, fontWeight: "700" },
  desc: { fontSize: 13, color: THEME.textMuted, marginTop: 8, lineHeight: 18 },
  priceLine: { fontSize: 14, fontWeight: "800", color: THEME.primary, marginTop: 10 },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: THEME.surfaceAlt,
    overflow: "hidden",
    marginTop: 8,
  },
  progressFill: { height: "100%", borderRadius: 4 },
  slotText: { fontSize: 11, color: THEME.textMuted, marginTop: 4 },
  actionsRow: { flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" },
  btn: {
    flex: 1,
    minWidth: 100,
    height: 38,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  btnText: { fontSize: 12, fontWeight: "700" },
  empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: THEME.text },
  emptyHint: { fontSize: 13, color: THEME.textMuted, textAlign: "center", maxWidth: 270 },
  modalSafe: { flex: 1, backgroundColor: THEME.bg },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: THEME.text },
  cancelText: { fontSize: 14, fontWeight: "600", color: THEME.textMuted },
  saveText: { fontSize: 14, fontWeight: "700", color: THEME.primary },
  modalBody: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 12, fontWeight: "700", color: THEME.text, marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: THEME.text,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  chipActive: { backgroundColor: THEME.primary, borderColor: THEME.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: THEME.text },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(30,27,75,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  dialog: { backgroundColor: THEME.surface, borderRadius: 16, padding: 16 },
});
