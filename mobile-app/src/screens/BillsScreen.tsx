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
import type {
  Bill,
  BillCalculation,
  BillDetail,
  BillingRun,
  BillingSummary,
  Page,
  PaymentMethod,
  Principal,
} from "../types";

const PAYMENT_METHODS: PaymentMethod[] = [
  "UPI",
  "NEFT",
  "CASH",
  "CHEQUE",
  "CARD",
  "NETBANKING",
  "ADJUSTMENT",
];

function money(val: string | number | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return `₹${val ?? "0.00"}`;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function BillsScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const canSeeAll = principal.permissions.includes("billing.read_all");
  const canPay = principal.permissions.includes("payment.record");
  const canPublish = principal.permissions.includes("billing.publish");

  const [bills, setBills] = useState<Bill[]>([]);
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [runs, setRuns] = useState<BillingRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Detail modal
  const [detailBill, setDetailBill] = useState<BillDetail | null>(null);
  const [detailTab, setDetailTab] = useState<"bill" | "calc">("bill");
  const [calc, setCalc] = useState<BillCalculation | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Payment modal
  const [payBill, setPayBill] = useState<Bill | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("UPI");
  const [payRef, setPayRef] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [billsRes, sumRes, runsRes] = await Promise.all([
        api.get<Page<Bill>>("/billing/bills", {
          page: 1,
          limit: 50,
          q: search.trim() || undefined,
          payment_status: statusFilter || undefined,
        }),
        canSeeAll ? api.get<BillingSummary>("/billing/summary").catch(() => null) : Promise.resolve(null),
        canPublish ? api.get<Page<BillingRun>>("/billing/runs", { page: 1, limit: 10 }).catch(() => null) : Promise.resolve(null),
      ]);
      setBills(Array.isArray(billsRes) ? billsRes : billsRes?.items ?? []);
      setSummary(sumRes);
      setRuns(runsRes?.items?.filter((r) => !r.published_at && r.bills_generated > 0) ?? []);
    } catch {
      setBills([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, statusFilter, canSeeAll, canPublish]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  const openBillDetail = async (billId: string) => {
    setDetailTab("bill");
    setCalc(null);
    setDetailLoading(true);
    try {
      const d = await api.get<BillDetail>(`/billing/bills/${billId}`);
      setDetailBill(d);
    } catch (e) {
      Alert.alert("Could not load bill", e instanceof ApiError ? e.message : "Request failed.");
    } finally {
      setDetailLoading(false);
    }
  };

  const loadCalculation = async (billId: string) => {
    setDetailTab("calc");
    if (calc) return;
    try {
      const c = await api.get<BillCalculation>(`/billing/bills/${billId}/calculation`);
      setCalc(c);
    } catch {
      setCalc(null);
    }
  };

  const publishRun = (run: BillingRun) => {
    Alert.alert(
      `Publish ${run.bills_generated} bill(s)?`,
      `${run.template_name ?? "Billing run"} · ${run.period_label}. Publishing is irreversible.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Publish",
          onPress: () => {
            void (async () => {
              try {
                await api.post(`/billing/runs/${run.id}/publish`);
                await load(true);
              } catch (e) {
                Alert.alert("Publish failed", e instanceof ApiError ? e.message : "Request failed.");
              }
            })();
          },
        },
      ],
    );
  };

  const openPayment = (bill: Bill) => {
    setPayBill(bill);
    setPayAmount(String(bill.balance_due));
    setPayMethod("UPI");
    setPayRef("");
    setPayError(null);
  };

  const recordPayment = async () => {
    if (!payBill) return;
    if (!payAmount.trim() || Number(payAmount) <= 0) {
      setPayError("Enter a positive payment amount.");
      return;
    }
    setBusy(true);
    setPayError(null);
    try {
      await api.post("/payments", {
        bill_id: payBill.id,
        amount: payAmount.trim(),
        method: payMethod,
        reference_number: payRef.trim() || null,
      });
      setPayBill(null);
      await load(true);
    } catch (e) {
      setPayError(e instanceof ApiError ? e.message : "Could not record payment.");
    } finally {
      setBusy(false);
    }
  };

  const statusTone = (status: string) => {
    const s = status.toUpperCase();
    if (s === "PAID" || s === "SUCCESS") return { bg: theme.successSubtle, color: theme.success };
    if (s === "OVERDUE" || s === "FAILED") return { bg: theme.dangerSubtle, color: theme.danger };
    if (s === "PARTIAL") return { bg: theme.warningSubtle, color: theme.warning };
    return { bg: theme.surfaceAlt, color: theme.textMuted };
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
        {summary ? (
          <View style={styles.statGrid}>
            <StatBox label="Total Billed" value={money(summary.total_billed)} color={theme.primary} styles={styles} />
            <StatBox label="Collected" value={money(summary.total_collected)} color={theme.success} styles={styles} />
            <StatBox label="Outstanding" value={money(summary.total_outstanding)} color={theme.danger} styles={styles} />
          </View>
        ) : null}

        {runs.map((run) => (
          <View key={run.id} style={styles.draftBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.draftTitle}>Draft Run: {run.period_label}</Text>
              <Text style={styles.draftMeta}>
                {run.template_name ?? "Template"} · {run.bills_generated} bill(s) · {money(run.total_amount)}
              </Text>
            </View>
            <Pressable style={styles.publishBtn} onPress={() => publishRun(run)}>
              <Text style={styles.publishBtnText}>Publish</Text>
            </Pressable>
          </View>
        ))}

        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={16} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search bill number or flat…"
            placeholderTextColor={theme.textMuted}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { key: "", label: "All" },
            { key: "UNPAID", label: "Unpaid" },
            { key: "PARTIAL", label: "Partial" },
            { key: "PAID", label: "Paid" },
            { key: "OVERDUE", label: "Overdue" },
          ].map((item) => (
            <Pressable
              key={item.key || "all"}
              style={[styles.chip, statusFilter === item.key && styles.chipActive]}
              onPress={() => setStatusFilter(item.key)}
            >
              <Text style={[styles.chipText, statusFilter === item.key && styles.chipTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
        ) : bills.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="receipt-outline" size={32} color={theme.textMuted} />
            <Text style={styles.emptyText}>No bills found.</Text>
          </View>
        ) : (
          bills.map((bill) => {
            const tone = statusTone(bill.payment_status);
            const hasDue = Number(bill.balance_due) > 0;
            return (
              <Pressable key={bill.id} style={styles.card} onPress={() => void openBillDetail(bill.id)}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.flatTitle}>Flat {bill.flat_number ?? "—"}</Text>
                    <Text style={styles.monoMeta}>{bill.bill_number} · {bill.period_label}</Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.badgeText, { color: tone.color }]}>{bill.payment_status}</Text>
                  </View>
                </View>
                <View style={styles.cardBottom}>
                  <View>
                    <Text style={styles.metaLabel}>Total: <Text style={styles.metaBold}>{money(bill.total)}</Text></Text>
                    <Text style={styles.metaLabel}>Due: <Text style={[styles.metaBold, hasDue && { color: theme.danger }]}>{money(bill.balance_due)}</Text></Text>
                  </View>
                  {canPay && hasDue ? (
                    <Pressable style={styles.payBtn} onPress={() => openPayment(bill)}>
                      <Text style={styles.payBtnText}>Record Pay</Text>
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Bill Detail Modal */}
      <Modal
        visible={detailBill !== null || detailLoading}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailBill(null)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {detailBill ? `Flat ${detailBill.flat_number ?? ""} · ${detailBill.bill_number}` : "Loading…"}
              </Text>
              <Pressable onPress={() => setDetailBill(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {detailLoading || !detailBill ? (
              <ActivityIndicator size="large" color={theme.primary} style={{ padding: 24 }} />
            ) : (
              <>
                <View style={styles.segment}>
                  <Pressable
                    style={[styles.segBtn, detailTab === "bill" && styles.segActive]}
                    onPress={() => setDetailTab("bill")}
                  >
                    <Text style={[styles.segText, detailTab === "bill" && styles.segTextActive]}>Bill</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.segBtn, detailTab === "calc" && styles.segActive]}
                    onPress={() => void loadCalculation(detailBill.id)}
                  >
                    <Text style={[styles.segText, detailTab === "calc" && styles.segTextActive]}>How Calculated</Text>
                  </Pressable>
                </View>

                {detailTab === "bill" ? (
                  <View style={{ marginTop: 12 }}>
                    <Row label="Period" value={detailBill.period_label} styles={styles} />
                    <Row label="Due Date" value={detailBill.due_date} styles={styles} />
                    <Row label="Status" value={`${detailBill.status} / ${detailBill.payment_status}`} styles={styles} />
                    {(detailBill.line_items ?? []).map((li, i) => (
                      <Row
                        key={li.id ?? `${li.code}-${i}`}
                        label={li.label}
                        value={`${li.is_credit ? "−" : ""}${money(li.amount)}`}
                        styles={styles}
                      />
                    ))}
                    <Row label="Total" value={money(detailBill.total)} bold styles={styles} />
                    <Row label="Paid" value={money(detailBill.amount_paid)} styles={styles} />
                    <Row label="Balance Due" value={money(detailBill.balance_due)} bold styles={styles} />
                  </View>
                ) : (
                  <View style={{ marginTop: 12, gap: 8 }}>
                    {(calc?.trace ?? []).length === 0 ? (
                      <Text style={styles.emptyText}>No calculation trace stored.</Text>
                    ) : (
                      (calc?.trace ?? []).map((t, idx) => (
                        <View key={idx} style={styles.traceItem}>
                          <Text style={styles.traceTitle}>
                            {idx + 1}. {t.label || t.node_type} = {t.result}
                          </Text>
                          {t.detail ? <Text style={styles.traceDetail}>{t.detail}</Text> : null}
                        </View>
                      ))
                    )}
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Record Payment Modal */}
      <Modal visible={payBill !== null} transparent animationType="slide" onRequestClose={() => setPayBill(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Record Payment</Text>
              <Pressable onPress={() => setPayBill(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {payBill ? (
              <Text style={styles.monoMeta}>
                {payBill.bill_number} · Flat {payBill.flat_number} · Due {money(payBill.balance_due)}
              </Text>
            ) : null}
            {payError ? <Text style={[styles.errorBox, { marginTop: 8 }]}>{payError}</Text> : null}
            <Text style={styles.label}>Amount *</Text>
            <TextInput style={styles.input} value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" />
            <Text style={styles.label}>Method</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {PAYMENT_METHODS.map((m) => (
                <Pressable key={m} style={[styles.chip, payMethod === m && styles.chipActive]} onPress={() => setPayMethod(m)}>
                  <Text style={[styles.chipText, payMethod === m && styles.chipTextActive]}>{m}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={styles.label}>Reference Number (optional)</Text>
            <TextInput style={styles.input} value={payRef} onChangeText={setPayRef} placeholder="UTR / cheque #" placeholderTextColor={theme.textMuted} />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setPayBill(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => void recordPayment()}>
                <Text style={styles.saveText}>{busy ? "Saving…" : "Record"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function StatBox({ label, value, color, styles }: { label: string; value: string; color: string; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.statCard}>
      <Text style={[styles.statVal, { color }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.statLbl}>{label}</Text>
    </View>
  );
}

function Row({ label, value, bold, styles }: { label: string; value: string; bold?: boolean; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLbl, bold && { fontWeight: "700", color: styles.rowVal.color }]}>{label}</Text>
      <Text style={[styles.rowVal, bold && { fontWeight: "700" }]}>{value}</Text>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    statGrid: { flexDirection: "row", gap: 8, marginBottom: 12 },
    statCard: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 10,
      alignItems: "center",
    },
    statVal: { fontSize: 13, fontWeight: "700" },
    statLbl: { fontSize: 10, color: theme.textMuted, marginTop: 2, fontWeight: "600" },
    draftBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: theme.warningSubtle,
      borderRadius: 10,
      padding: 12,
      marginBottom: 10,
    },
    draftTitle: { fontSize: 13, fontWeight: "700", color: theme.warning },
    draftMeta: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    publishBtn: { backgroundColor: theme.primary, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 6 },
    publishBtnText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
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
    cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
    flatTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
    monoMeta: { fontSize: 11, color: theme.textMuted, fontFamily: "monospace", marginTop: 1 },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 10, fontWeight: "700" },
    cardBottom: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    metaLabel: { fontSize: 12, color: theme.textMuted },
    metaBold: { color: theme.text, fontWeight: "700" },
    payBtn: { backgroundColor: theme.primarySubtle, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
    payBtnText: { fontSize: 12, fontWeight: "700", color: theme.primary },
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
    modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
    modalTitle: { fontSize: 16, fontWeight: "700", color: theme.text, flex: 1, paddingRight: 8 },
    segment: { flexDirection: "row", backgroundColor: theme.background, borderRadius: 8, padding: 3 },
    segBtn: { flex: 1, paddingVertical: 7, alignItems: "center", borderRadius: 6 },
    segActive: { backgroundColor: theme.primary },
    segText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    segTextActive: { color: theme.primaryForeground },
    row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border },
    rowLbl: { fontSize: 13, color: theme.textMuted },
    rowVal: { fontSize: 13, color: theme.text, fontWeight: "600" },
    traceItem: { backgroundColor: theme.background, padding: 10, borderRadius: 8 },
    traceTitle: { fontSize: 12, fontFamily: "monospace", color: theme.text, fontWeight: "600" },
    traceDetail: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 8, borderRadius: 6 },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    input: {
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      color: theme.text,
    },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, backgroundColor: theme.primary, alignItems: "center" },
    saveText: { fontSize: 14, fontWeight: "700", color: theme.primaryForeground },
  });
