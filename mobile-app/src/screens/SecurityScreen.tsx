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

interface Incident {
  id: string;
  title: string;
  description?: string | null;
  severity: string;
  status: string;
  location?: string | null;
  reported_by_name?: string | null;
  action_taken?: string | null;
  people_involved?: number | null;
  occurred_at?: string | null;
}

interface SecurityDash {
  open_incidents: number;
  critical_incidents: number;
  incidents_this_month: number;
  visitors?: { on_premises: number; awaiting_approval: number; entries_today: number };
}

const SEVERITIES = ["MINOR", "MODERATE", "MAJOR", "CRITICAL"];
const STATUS_OPTIONS = ["REPORTED", "INVESTIGATING", "RESOLVED", "CLOSED"];
const PAGE_SIZE = 20;

const IncidentCard = memo(function IncidentCard({
  item,
  canManage,
  onSelect,
  theme,
  styles,
}: {
  item: Incident;
  canManage: boolean;
  onSelect: (inc: Incident) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const critical = item.severity === "CRITICAL" || item.severity === "MAJOR";
  return (
    <Pressable style={styles.card} onPress={() => canManage && onSelect(item)}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{item.title}</Text>
          {item.location ? <Text style={styles.sub}>{item.location}</Text> : null}
        </View>
        <View style={[styles.badge, critical ? styles.badgeDanger : styles.badgeWarn]}>
          <Text
            style={[
              styles.badgeText,
              { color: critical ? theme.danger : theme.warning },
            ]}
          >
            {item.severity}
          </Text>
        </View>
      </View>
      {item.description ? (
        <Text style={styles.desc} numberOfLines={2}>
          {item.description}
        </Text>
      ) : null}
      <View style={styles.metaRow}>
        <Text style={styles.pill}>{item.status.replaceAll("_", " ")}</Text>
        {item.reported_by_name ? <Text style={styles.pill}>By {item.reported_by_name}</Text> : null}
        {item.occurred_at ? <Text style={styles.pill}>{item.occurred_at.slice(0, 10)}</Text> : null}
      </View>
    </Pressable>
  );
});

export function SecurityScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const canManage =
    principal.is_super_admin ||
    principal.permissions.includes("security.manage") ||
    principal.permissions.includes("security.report_incident");

  const [items, setItems] = useState<Incident[]>([]);
  const [dash, setDash] = useState<SecurityDash | null>(null);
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
  const [selected, setSelected] = useState<Incident | null>(null);
  const fetchingRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadDash = useCallback(async () => {
    try {
      setDash(await api.get<SecurityDash>("/security/dashboard"));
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
        const res = await api.get<Page<Incident>>("/security/incidents", {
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
        setError(e instanceof ApiError ? e.message : "Could not load incidents.");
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
    void loadDash();
  }, [loadDash]);

  const reloadAll = useCallback(() => {
    void fetchPage(1, "refresh");
    void loadDash();
  }, [fetchPage, loadDash]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || page >= pages) return;
    void fetchPage(page + 1, "append");
  }, [fetchPage, loading, loadingMore, refreshing, page, pages]);

  const listHeader = useMemo(
    () => (
      <View style={{ marginBottom: 10 }}>
        {dash ? (
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Open</Text>
              <Text style={[styles.statValue, { color: theme.danger }]}>{dash.open_incidents}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Critical</Text>
              <Text style={styles.statValue}>{dash.critical_incidents}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>On site</Text>
              <Text style={[styles.statValue, { color: theme.success }]}>
                {dash.visitors?.on_premises ?? 0}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search incident, location…"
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
          {["", ...STATUS_OPTIONS].map((st) => (
            <Pressable
              key={st || "ALL"}
              style={[styles.chip, statusFilter === st && styles.chipSelected]}
              onPress={() => setStatusFilter(st)}
            >
              <Text style={[styles.chipText, statusFilter === st && styles.chipTextSelected]}>
                {st || "All"}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.metaBar}>
          <Text style={styles.countText}>
            Showing {items.length} of {total}
          </Text>
          {canManage ? (
            <Pressable style={styles.primaryBtn} onPress={() => setCreateOpen(true)}>
              <Ionicons name="add" size={16} color={theme.primaryForeground} />
              <Text style={styles.primaryBtnText}>Report incident</Text>
            </Pressable>
          ) : null}
        </View>
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
      </View>
    ),
    [dash, searchText, statusFilter, items.length, total, canManage, error, styles, theme],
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
            <IncidentCard
              item={item}
              canManage={canManage}
              onSelect={setSelected}
              theme={theme}
              styles={styles}
            />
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
              <Ionicons name="shield-checkmark-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>No security incidents</Text>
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

      <ReportIncidentModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          reloadAll();
        }}
        theme={theme}
        styles={styles}
      />

      {selected ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setSelected(null)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{selected.title}</Text>
                <Pressable onPress={() => setSelected(null)}>
                  <Ionicons name="close" size={22} color={theme.textMuted} />
                </Pressable>
              </View>
              <Text style={styles.desc}>{selected.description || "No description."}</Text>
              <Text style={styles.inputLabel}>Update status</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
                {STATUS_OPTIONS.map((st) => (
                  <Pressable
                    key={st}
                    style={[styles.chip, selected.status === st && styles.chipSelected]}
                    onPress={() => {
                      void (async () => {
                        try {
                          await api.patch(`/security/incidents/${selected.id}`, { status: st });
                          setSelected(null);
                          reloadAll();
                        } catch (e) {
                          toastError("Error", e instanceof ApiError ? e.message : "Could not update.");
                        }
                      })();
                    }}
                  >
                    <Text
                      style={[styles.chipText, selected.status === st && styles.chipTextSelected]}
                    >
                      {st}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function ReportIncidentModal({
  visible,
  onClose,
  onSaved,
  theme,
  styles,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("MODERATE");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle("");
    setLocation("");
    setDescription("");
    setSeverity("MODERATE");
  }, [visible]);

  const submit = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      await api.post("/security/incidents", {
        title: title.trim(),
        location: location.trim() || null,
        description: description.trim() || title.trim(),
        severity,
      });
      onSaved();
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not report incident.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Report incident</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>
          <Text style={styles.inputLabel}>Title *</Text>
          <TextInput
            style={styles.textInput}
            value={title}
            onChangeText={setTitle}
            placeholder="Barrier gate fault"
            placeholderTextColor={theme.textMuted}
          />
          <Text style={styles.inputLabel}>Location</Text>
          <TextInput
            style={styles.textInput}
            value={location}
            onChangeText={setLocation}
            placeholder="Main gate"
            placeholderTextColor={theme.textMuted}
          />
          <Text style={styles.inputLabel}>Severity</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {SEVERITIES.map((s) => (
              <Pressable
                key={s}
                style={[styles.chip, severity === s && styles.chipSelected]}
                onPress={() => setSeverity(s)}
              >
                <Text style={[styles.chipText, severity === s && styles.chipTextSelected]}>
                  {s}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.inputLabel}>Description</Text>
          <TextInput
            style={[styles.textInput, { height: 76, textAlignVertical: "top", paddingTop: 10 }]}
            multiline
            value={description}
            onChangeText={setDescription}
            placeholder="Details…"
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
                <Text style={styles.submitBtnText}>Submit</Text>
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
    desc: { fontSize: 12, color: theme.textMuted, marginTop: 6 },
    badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, alignSelf: "flex-start" },
    badgeDanger: { backgroundColor: theme.dangerSubtle },
    badgeWarn: { backgroundColor: theme.warningSubtle },
    badgeText: { fontSize: 10, fontWeight: "700" },
    metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
    pill: {
      fontSize: 11,
      color: theme.textMuted,
      backgroundColor: theme.surfaceAlt,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      overflow: "hidden",
    },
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
      maxHeight: "85%",
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
    },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text, flex: 1 },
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
      minWidth: 90,
    },
    submitBtnText: { color: theme.primaryForeground, fontSize: 13, fontWeight: "700" },
  });
