import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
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

import { toastError } from "../services/toast";
import { api, ApiError } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { BillV2Record } from "../types";
import { showConfirm } from "../services/confirm";

function parseNumericValue(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "");
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? value.toLocaleString("en-IN")
      : value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return String(value);
}

function billSum(bill: BillV2Record): number {
  return (bill.items ?? []).reduce((sum, item) => {
    const n = parseNumericValue(item.value);
    return n !== null ? sum + n : sum;
  }, 0);
}

export function BillsV2Screen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [bills, setBills] = useState<BillV2Record[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedFormula, setSelectedFormula] = useState("ALL");
  const [selectedBill, setSelectedBill] = useState<BillV2Record | null>(null);
  const [showTrace, setShowTrace] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await api.get<BillV2Record[]>("/bill-builder-v2/bills");
      setBills(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load Bills V2.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const formulaNames = useMemo(() => {
    const set = new Set<string>();
    for (const b of bills) set.add(b.formula_name);
    return Array.from(set).sort();
  }, [bills]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (selectedFormula !== "ALL" && b.formula_name !== selectedFormula) return false;
      if (!q) return true;
      return (
        b.bill_number.toLowerCase().includes(q) ||
        b.formula_name.toLowerCase().includes(q) ||
        b.flat_number.toLowerCase().includes(q) ||
        (b.building_name ?? "").toLowerCase().includes(q) ||
        b.period_label.toLowerCase().includes(q)
      );
    });
  }, [bills, search, selectedFormula]);

  const confirmDelete = (bill: BillV2Record) => {
    showConfirm({
      title: `Delete ${bill.bill_number}?`,
      message: "This removes the generated V2 bill.",
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/bill-builder-v2/bills/${bill.id}`);
            setBills((prev) => prev.filter((b) => b.id !== bill.id));
            if (selectedBill?.id === bill.id) setSelectedBill(null);
          } catch (e) {
            toastError("Delete failed", e instanceof ApiError ? e.message : "Request failed.");
          }
        })();
      },
    });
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
        {error ? <Text style={styles.errorBox}>{error}</Text> : null}

        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={16} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search bill, flat, formula…"
            placeholderTextColor={theme.textMuted}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {["ALL", ...formulaNames].map((name) => (
            <Pressable
              key={name}
              style={[styles.chip, selectedFormula === name && styles.chipActive]}
              onPress={() => setSelectedFormula(name)}
            >
              <Text style={[styles.chipText, selectedFormula === name && styles.chipTextActive]}>
                {name === "ALL" ? `All (${bills.length})` : name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
        ) : filtered.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="receipt-outline" size={32} color={theme.textMuted} />
            <Text style={styles.emptyText}>No V2 bills yet.</Text>
          </View>
        ) : (
          filtered.map((bill) => (
            <Pressable
              key={bill.id}
              style={styles.card}
              onPress={() => {
                setSelectedBill(bill);
                setShowTrace(false);
              }}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.billNum}>{bill.bill_number}</Text>
                  <Text style={styles.formula}>{bill.formula_name}</Text>
                  <Text style={styles.meta}>
                    Flat {bill.flat_number}
                    {bill.building_name ? ` · ${bill.building_name}` : ""} · {bill.period_label}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  <Text style={styles.total}>
                    ₹{billSum(bill).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </Text>
                  <Pressable style={styles.iconBtn} onPress={() => confirmDelete(bill)}>
                    <Ionicons name="trash-outline" size={16} color={theme.danger} />
                  </Pressable>
                </View>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>

      <Modal visible={selectedBill !== null} transparent animationType="slide" onRequestClose={() => setSelectedBill(null)}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.billNum}>{selectedBill?.bill_number}</Text>
                <Text style={styles.modalTitle}>{selectedBill?.formula_name}</Text>
              </View>
              <Pressable onPress={() => setSelectedBill(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {selectedBill ? (
              <>
                <View style={styles.metaGrid}>
                  <Text style={styles.meta}>Flat: <Text style={styles.bold}>{selectedBill.flat_number}</Text></Text>
                  <Text style={styles.meta}>Period: <Text style={styles.bold}>{selectedBill.period_label}</Text></Text>
                  <Text style={styles.meta}>Status: <Text style={styles.bold}>{selectedBill.status}</Text></Text>
                  <Text style={styles.meta}>Schedule: <Text style={styles.bold}>{selectedBill.duration_type}</Text></Text>
                </View>

                <Text style={styles.sectionHeading}>Breakdown</Text>
                {(selectedBill.items ?? []).map((item, i) => (
                  <View key={`${item.key}-${i}`} style={styles.row}>
                    <Text style={styles.rowLbl}>{item.label || item.key}</Text>
                    <Text style={styles.rowVal}>{formatValue(item.value)}</Text>
                  </View>
                ))}
                <View style={[styles.row, { borderBottomWidth: 0 }]}>
                  <Text style={[styles.rowLbl, styles.bold]}>Total</Text>
                  <Text style={[styles.total, { fontSize: 16 }]}>
                    ₹{billSum(selectedBill).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </Text>
                </View>

                {(selectedBill.trace ?? []).length > 0 ? (
                  <View style={styles.traceBox}>
                    <Pressable style={styles.traceHeader} onPress={() => setShowTrace((v) => !v)}>
                      <Text style={styles.meta}>Calculation Steps ({selectedBill.trace.length})</Text>
                      <Ionicons name={showTrace ? "chevron-up" : "chevron-down"} size={16} color={theme.textMuted} />
                    </Pressable>
                    {showTrace
                      ? selectedBill.trace.map((line, i) => (
                          <Text key={i} style={styles.traceLine}>{i + 1}. {line}</Text>
                        ))
                      : null}
                  </View>
                ) : null}
              </>
            ) : null}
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
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 8, borderRadius: 6, marginBottom: 10 },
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
    chipActive: { borderColor: theme.primary, backgroundColor: theme.primarySubtle },
    chipText: { fontSize: 12, color: theme.textMuted, fontWeight: "500" },
    chipTextActive: { color: theme.primary, fontWeight: "700" },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
    billNum: { fontFamily: "monospace", fontSize: 11, color: theme.textMuted },
    formula: { fontSize: 14, fontWeight: "700", color: theme.text, marginTop: 1 },
    meta: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
    bold: { color: theme.text, fontWeight: "700" },
    total: { fontSize: 14, fontWeight: "700", color: theme.primary, fontFamily: "monospace" },
    iconBtn: { padding: 4 },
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
    modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 },
    modalTitle: { fontSize: 17, fontWeight: "700", color: theme.text },
    metaGrid: { backgroundColor: theme.background, borderRadius: 10, padding: 12, gap: 4, marginBottom: 12 },
    sectionHeading: { fontSize: 12, fontWeight: "700", color: theme.textMuted, textTransform: "uppercase", marginBottom: 6 },
    row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border },
    rowLbl: { fontSize: 13, color: theme.text },
    rowVal: { fontSize: 13, fontFamily: "monospace", color: theme.text, fontWeight: "600" },
    traceBox: { marginTop: 12, backgroundColor: theme.background, borderRadius: 8, padding: 10 },
    traceHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    traceLine: { fontFamily: "monospace", fontSize: 11, color: theme.text, marginTop: 4 },
  });
