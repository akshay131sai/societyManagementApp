import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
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
import { ApiError, api } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Page, Principal } from "../types";

interface Visitor {
  id: string;
  visitor_name: string;
  phone?: string | null;
  visitor_type?: string | null;
  purpose?: string | null;
  vehicle_number?: string | null;
  pass_code?: string | null;
  flat_number?: string | null;
  status: string;
  created_at?: string | null;
}

interface VisitorSummary {
  on_premises: number;
  expected_today: number;
  awaiting_approval: number;
  entries_today: number;
}

const STATUS_FILTERS = ["", "PENDING_APPROVAL", "APPROVED", "CHECKED_IN", "CHECKED_OUT", "DENIED"];
const PAGE_SIZE = 20;

const VisitorCard = memo(function VisitorCard({
  item,
  onAction,
  theme,
  styles,
}: {
  item: Visitor;
  onAction: (v: Visitor, action: string) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const pending = ["PENDING", "WAITING", "PENDING_APPROVAL", "AWAITING_APPROVAL"].includes(item.status);
  const checkedIn = item.status === "CHECKED_IN";
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{item.visitor_name}</Text>
          <Text style={styles.sub}>
            {item.purpose || item.visitor_type || "Visit"}
            {item.flat_number ? ` · Flat ${item.flat_number}` : ""}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            checkedIn ? styles.badgeOk : pending ? styles.badgeWarn : styles.badgeNeutral,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: checkedIn ? theme.success : pending ? theme.warning : theme.text },
            ]}
          >
            {item.status.replaceAll("_", " ")}
          </Text>
        </View>
      </View>

      <View style={styles.metaRow}>
        {item.pass_code ? <Text style={styles.codePill}>Pass: {item.pass_code}</Text> : null}
        {item.phone ? <Text style={styles.pill}>{item.phone}</Text> : null}
        {item.vehicle_number ? <Text style={styles.pill}>{item.vehicle_number}</Text> : null}
      </View>

      {pending ? (
        <View style={styles.btnRow}>
          <Pressable style={styles.denyBtn} onPress={() => onAction(item, "DENY")}>
            <Text style={styles.denyText}>Deny</Text>
          </Pressable>
          <Pressable style={styles.approveBtn} onPress={() => onAction(item, "APPROVE")}>
            <Text style={styles.approveText}>Approve</Text>
          </Pressable>
        </View>
      ) : checkedIn ? (
        <View style={styles.btnRow}>
          <Pressable style={styles.denyBtn} onPress={() => onAction(item, "CHECK_OUT")}>
            <Text style={[styles.denyText, { color: theme.primary }]}>Check out</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

export function VisitorsScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [items, setItems] = useState<Visitor[]>([]);
  const [summary, setSummary] = useState<VisitorSummary | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const fetchingRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await api.get<VisitorSummary>("/visitors/summary"));
    } catch {
      /* non-fatal */
    }
  }, []);

  const fetchPage = useCallback(
    async (targetPage: number, mode: "reset" | "append" | "refresh") => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      if (mode === "reset") setLoading(true);
      if (mode === "append") setLoadingMore(true);
      if (mode === "refresh") setRefreshing(true);
      try {
        const res = await api.get<Page<Visitor>>("/visitors", {
          page: targetPage,
          limit: PAGE_SIZE,
          q: debouncedQ || undefined,
          status: statusFilter || undefined,
        });
        const next = res.items ?? [];
        setPage(res.page ?? targetPage);
        setTotal(res.total ?? next.length);
        setPages(res.pages ?? Math.max(1, Math.ceil((res.total ?? next.length) / PAGE_SIZE)));
        setItems((prev) => {
          if (mode !== "append") return next;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...next.filter((x) => !seen.has(x.id))];
        });
        setError(null);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Could not load visitors.");
      } finally {
        fetchingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [debouncedQ, statusFilter],
  );

  useEffect(() => {
    void fetchPage(1, "reset");
  }, [fetchPage]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const reloadAll = useCallback(() => {
    void fetchPage(1, "refresh");
    void loadSummary();
  }, [fetchPage, loadSummary]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || page >= pages) return;
    void fetchPage(page + 1, "append");
  }, [fetchPage, loading, loadingMore, refreshing, page, pages]);

  const handleAction = useCallback(
    async (v: Visitor, action: string) => {
      try {
        if (action === "CHECK_OUT") {
          await api.post(`/visitors/${v.id}/check-out`, {});
        } else if (action === "APPROVE") {
          await api.post(`/visitors/${v.id}/decision`, { approved: true });
        } else if (action === "DENY") {
          await api.post(`/visitors/${v.id}/decision`, {
            approved: false,
            reason: "Denied by resident",
          });
        }
        reloadAll();
      } catch (e) {
        toastError("Error", e instanceof ApiError ? e.message : "Action failed.");
      }
    },
    [reloadAll],
  );

  const listHeader = useMemo(
    () => (
      <View style={{ marginBottom: 10 }}>
        {summary ? (
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>On site</Text>
              <Text style={[styles.statValue, { color: theme.success }]}>{summary.on_premises}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Waiting</Text>
              <Text style={[styles.statValue, { color: theme.warning }]}>
                {summary.awaiting_approval}
              </Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Today</Text>
              <Text style={[styles.statValue, { color: theme.primary }]}>{summary.entries_today}</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, vehicle or pass code…"
            placeholderTextColor={theme.textMuted}
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText ? (
            <Pressable onPress={() => setSearchText("")}>
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
        >
          {STATUS_FILTERS.map((st) => (
            <Pressable
              key={st || "ALL"}
              style={[styles.chip, statusFilter === st && styles.chipSelected]}
              onPress={() => setStatusFilter(st)}
            >
              <Text style={[styles.chipText, statusFilter === st && styles.chipTextSelected]}>
                {st ? st.replaceAll("_", " ") : "All"}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.metaBar}>
          <Text style={styles.countText}>
            Showing {items.length} of {total}
          </Text>
          <Pressable style={styles.primaryBtn} onPress={() => setCreateOpen(true)}>
            <Ionicons name="add" size={16} color={theme.primaryForeground} />
            <Text style={styles.primaryBtnText}>Pre-approve</Text>
          </Pressable>
        </View>
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
      </View>
    ),
    [summary, searchText, statusFilter, items.length, total, error, styles, theme],
  );

  return (
    <View style={styles.root}>
      {loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          renderItem={({ item }) => (
            <VisitorCard item={item} onAction={handleAction} theme={theme} styles={styles} />
          )}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeader}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footer}>
                <ActivityIndicator size="small" color={theme.primary} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="person-add-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>No visitors yet</Text>
            </View>
          }
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={reloadAll}
              colors={[theme.primary]}
              tintColor={theme.primary}
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews
        />
      )}

      <PreApproveModal
        visible={createOpen}
        defaultFlatId={principal.flat_ids[0]}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          reloadAll();
        }}
        theme={theme}
        styles={styles}
      />
    </View>
  );
}

function PreApproveModal({
  visible,
  defaultFlatId,
  onClose,
  onSaved,
  theme,
  styles,
}: {
  visible: boolean;
  defaultFlatId?: string;
  onClose: () => void;
  onSaved: () => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [purpose, setPurpose] = useState("Guest visit");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName("");
    setPhone("");
    setPurpose("Guest visit");
  }, [visible]);

  const submit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.post("/visitors/pre-approvals", {
        visitor_name: name.trim(),
        phone: phone.trim() || null,
        purpose: purpose.trim() || "Guest visit",
        visitor_type: "GUEST",
        flat_id: defaultFlatId || undefined,
      });
      onSaved();
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not pre-approve visitor.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Pre-approve guest</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>
          <Text style={styles.inputLabel}>Visitor name *</Text>
          <TextInput
            style={styles.textInput}
            value={name}
            onChangeText={setName}
            placeholder="Guest name"
            placeholderTextColor={theme.textMuted}
          />
          <Text style={styles.inputLabel}>Phone</Text>
          <TextInput
            style={styles.textInput}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="9822012345"
            placeholderTextColor={theme.textMuted}
          />
          <Text style={styles.inputLabel}>Purpose</Text>
          <TextInput
            style={styles.textInput}
            value={purpose}
            onChangeText={setPurpose}
            placeholder="Guest visit"
            placeholderTextColor={theme.textMuted}
          />
          <View style={styles.modalFooter}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.submitBtn} disabled={saving} onPress={() => void submit()}>
              {saving ? (
                <ActivityIndicator color={theme.primaryForeground} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Create pass</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.background },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.background,
    },
    statsRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
    statCard: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: Math.max(8, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 12,
      alignItems: "center",
    },
    statLabel: { fontSize: 11, color: theme.textMuted },
    statValue: { fontSize: 20, fontWeight: "700", color: theme.text, marginTop: 2 },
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
    countText: { fontSize: 12, color: theme.textMuted },
    primaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: Math.max(6, theme.radius - 4),
      backgroundColor: theme.primary,
    },
    primaryBtnText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    cardTop: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
    title: { fontSize: 15, fontWeight: "700", color: theme.text },
    sub: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
    badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, alignSelf: "flex-start" },
    badgeOk: { backgroundColor: theme.successSubtle },
    badgeWarn: { backgroundColor: theme.warningSubtle },
    badgeNeutral: { backgroundColor: theme.surfaceAlt },
    badgeText: { fontSize: 10, fontWeight: "700" },
    metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
    codePill: {
      fontSize: 11,
      fontWeight: "700",
      color: theme.primary,
      backgroundColor: theme.primarySubtle,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      overflow: "hidden",
    },
    pill: {
      fontSize: 11,
      color: theme.textMuted,
      backgroundColor: theme.surfaceAlt,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      overflow: "hidden",
    },
    btnRow: { flexDirection: "row", gap: 8, marginTop: 12 },
    denyBtn: {
      flex: 1,
      height: 36,
      borderRadius: Math.max(6, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: "center",
      justifyContent: "center",
    },
    denyText: { fontSize: 12, fontWeight: "600", color: theme.danger },
    approveBtn: {
      flex: 1,
      height: 36,
      borderRadius: Math.max(6, theme.radius - 4),
      backgroundColor: theme.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    approveText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    footer: { paddingVertical: 16, alignItems: "center" },
    emptyBox: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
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
      borderRadius: Math.max(6, theme.radius - 4),
      padding: 10,
      marginBottom: 10,
    },
    errorText: { fontSize: 12, color: theme.danger },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalSheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
    },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text },
    inputLabel: { fontSize: 12, fontWeight: "600", color: theme.text, marginTop: 10, marginBottom: 5 },
    textInput: {
      height: 44,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 12,
      fontSize: 14,
      color: theme.text,
      backgroundColor: theme.surfaceAlt,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surfaceAlt,
    },
    chipSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
    chipText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    chipTextSelected: { color: theme.primaryForeground },
    modalFooter: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 16 },
    cancelBtn: {
      paddingHorizontal: 16,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: "center",
      justifyContent: "center",
    },
    cancelBtnText: { color: theme.text, fontSize: 13, fontWeight: "600" },
    submitBtn: {
      paddingHorizontal: 18,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.primary,
      alignItems: "center",
      justifyContent: "center",
      minWidth: 96,
    },
    submitBtnText: { color: theme.primaryForeground, fontSize: 13, fontWeight: "700" },
  });
