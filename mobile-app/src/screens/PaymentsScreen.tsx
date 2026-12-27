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
import type { Page, PaymentMethod, PaymentRecord } from "../types";

const METHODS: PaymentMethod[] = [
  "UPI",
  "NEFT",
  "CASH",
  "CHEQUE",
  "CARD",
  "NETBANKING",
  "ADJUSTMENT",
];

function money(val: string | number): string {
  const n = Number(val);
  if (!Number.isFinite(n)) return `₹${val}`;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function PaymentsScreen({ onOpenBills }: { onOpenBills?: () => void }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [items, setItems] = useState<PaymentRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("");

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<Page<PaymentRecord>>("/payments", { page: 1, limit: 50 });
      const rows = Array.isArray(res) ? res : res?.items ?? [];
      setItems(rows);
      setTotalCount(res?.total ?? rows.length);
    } catch {
      setItems([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((p) => {
      if (method && p.method !== method) return false;
      if (!q) return true;
      return (
        (p.bill_number ?? "").toLowerCase().includes(q) ||
        (p.reference_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, method, search]);

  const pageTotal = useMemo(
    () => filtered.reduce((sum, p) => sum + Number(p.amount || 0), 0),
    [filtered],
  );

  return (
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
      <View style={styles.statGrid}>
        <View style={styles.statCard}>
          <Text style={[styles.statVal, { color: theme.primary }]}>{totalCount}</Text>
          <Text style={styles.statLbl}>Payments Listed</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statVal, { color: theme.success }]} numberOfLines={1} adjustsFontSizeToFit>
            {money(pageTotal)}
          </Text>
          <Text style={styles.statLbl}>Total Shown</Text>
        </View>
      </View>

      {onOpenBills ? (
        <Pressable style={styles.cta} onPress={onOpenBills}>
          <Ionicons name="receipt-outline" size={16} color={theme.primary} />
          <Text style={styles.ctaText}>Go to Bills to Record Payment</Text>
          <Ionicons name="chevron-forward" size={16} color={theme.primary} />
        </Pressable>
      ) : null}

      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={16} color={theme.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search bill number or reference…"
          placeholderTextColor={theme.textMuted}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {["", ...METHODS].map((m) => (
          <Pressable
            key={m || "ALL"}
            style={[styles.chip, method === m && styles.chipActive]}
            onPress={() => setMethod(m)}
          >
            <Text style={[styles.chipText, method === m && styles.chipTextActive]}>
              {m || "All Methods"}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
      ) : filtered.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="wallet-outline" size={32} color={theme.textMuted} />
          <Text style={styles.emptyText}>No payments recorded yet.</Text>
        </View>
      ) : (
        filtered.map((p) => (
          <View key={p.id} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.billNum}>{p.bill_number ?? "On account"}</Text>
              <Text style={styles.meta}>
                {p.method}
                {p.reference_number ? ` · Ref: ${p.reference_number}` : ""}
              </Text>
              <Text style={styles.date}>
                {(p.paid_at ?? p.created_at ?? "").slice(0, 10) || "—"}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <Text style={styles.amount}>{money(p.amount)}</Text>
              <View style={styles.statusPill}>
                <Text style={styles.statusText}>{p.status}</Text>
              </View>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    statGrid: { flexDirection: "row", gap: 10, marginBottom: 12 },
    statCard: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 12,
      alignItems: "center",
    },
    statVal: { fontSize: 18, fontWeight: "700" },
    statLbl: { fontSize: 11, color: theme.textMuted, marginTop: 2, fontWeight: "600" },
    cta: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primarySubtle,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingVertical: 10,
      marginBottom: 12,
    },
    ctaText: { fontSize: 12, fontWeight: "700", color: theme.primary },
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
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    billNum: { fontFamily: "monospace", fontSize: 13, fontWeight: "700", color: theme.text },
    meta: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
    date: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
    amount: { fontSize: 15, fontWeight: "700", color: theme.success },
    statusPill: { backgroundColor: theme.successSubtle, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
    statusText: { fontSize: 10, fontWeight: "700", color: theme.success },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
  });
