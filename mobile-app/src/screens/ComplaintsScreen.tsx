import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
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
import { ApiError, api, resolveMediaUrl } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Complaint, ComplaintSummary, Page, Principal } from "../types";

const STATUS_FILTERS = ["", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
const PAGE_SIZE = 20;

const ComplaintCard = memo(function ComplaintCard({
  item,
  onAction,
  theme,
  styles,
}: {
  item: Complaint;
  onAction: (c: Complaint) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const closed = item.status === "CLOSED" || item.status === "RESOLVED";
  const thumbUri = resolveMediaUrl(item.photo_url);
  return (
    <Pressable style={styles.card} onPress={() => onAction(item)}>
      <View style={styles.cardTop}>
        {thumbUri ? (
          <Image source={{ uri: thumbUri }} style={styles.thumb} resizeMode="cover" />
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.ticket}>{item.ticket_number}</Text>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.placeLine} numberOfLines={1}>
            {formatComplaintPlace(item)}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            closed ? styles.badgeOk : item.is_overdue ? styles.badgeDanger : styles.badgeWarn,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              {
                color: closed ? theme.success : item.is_overdue ? theme.danger : theme.warning,
              },
            ]}
          >
            {displayComplaintStatusLabel(item)}
          </Text>
        </View>
      </View>

      {item.description ? (
        <Text style={styles.desc} numberOfLines={2}>
          {item.description}
        </Text>
      ) : null}

      <View style={styles.metaGrid}>
        <Text style={styles.metaPill}>{item.category.replaceAll("_", " ")}</Text>
        <Text style={[styles.metaPill, item.priority === "URGENT" && styles.urgentPill]}>
          {item.priority}
        </Text>
        {item.raised_by_name ? (
          <Text style={styles.metaPill}>Raised by {item.raised_by_name}</Text>
        ) : null}
        {item.status !== "RESOLVED" &&
        item.status !== "CLOSED" &&
        item.work_status === "PENDING_APPROVAL" ? (
          <Text style={[styles.metaPill, { backgroundColor: theme.infoSubtle, color: theme.info, fontWeight: "700" }]}>
            Pending Admin Approval
          </Text>
        ) : item.status !== "RESOLVED" &&
          item.status !== "CLOSED" &&
          item.work_status === "IN_PROGRESS" ? (
          <Text style={[styles.metaPill, { backgroundColor: theme.infoSubtle, color: theme.info, fontWeight: "700" }]}>
            Work Started
          </Text>
        ) : null}
        {item.location ? <Text style={styles.metaPill}>{item.location}</Text> : null}
        {item.assignee_name ? (
          <Text style={styles.metaPill}>👤 {item.assignee_name}</Text>
        ) : null}
        {(item.comment_count ?? 0) > 0 ? (
          <Text style={styles.metaPill}>💬 {item.comment_count}</Text>
        ) : null}
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.hint}>Tap to view photo, details &amp; comments</Text>
        <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
      </View>
    </Pressable>
  );
});

export function ComplaintsScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const canCreate =
    principal.is_super_admin || principal.permissions.includes("complaint.create");
  const canManage =
    principal.is_super_admin || principal.permissions.includes("complaint.manage");

  const [items, setItems] = useState<Complaint[]>([]);
  const [summary, setSummary] = useState<ComplaintSummary | null>(null);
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
  const [selected, setSelected] = useState<Complaint | null>(null);
  const fetchingRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadSummary = useCallback(async () => {
    if (!canManage) return;
    try {
      setSummary(await api.get<ComplaintSummary>("/complaints/summary"));
    } catch {
      /* non-fatal */
    }
  }, [canManage]);

  const fetchPage = useCallback(
    async (targetPage: number, mode: "reset" | "append" | "refresh") => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      if (mode === "reset") setLoading(true);
      if (mode === "append") setLoadingMore(true);
      if (mode === "refresh") setRefreshing(true);
      try {
        const res = await api.get<Page<Complaint>>("/complaints", {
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
        setError(e instanceof ApiError ? e.message : "Could not load complaints.");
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

  const renderItem = useCallback(
    ({ item }: { item: Complaint }) => (
      <ComplaintCard
        item={item}
        onAction={setSelected}
        theme={theme}
        styles={styles}
      />
    ),
    [theme, styles],
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerWrap}>
        {summary ? (
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Open</Text>
              <Text style={[styles.statValue, { color: theme.primary }]}>{summary.open}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Overdue</Text>
              <Text style={[styles.statValue, { color: theme.danger }]}>{summary.overdue}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Unassigned</Text>
              <Text style={styles.statValue}>{summary.unassigned}</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search ticket, title, flat or location…"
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
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <Pressable
                key={st || "ALL"}
                style={[styles.chip, active && styles.chipSelected]}
                onPress={() => setStatusFilter(st)}
              >
                <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                  {st ? st.replaceAll("_", " ") : "All"}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.metaBar}>
          <Text style={styles.countText}>
            Showing {items.length} of {total}
          </Text>
          {canCreate ? (
            <Pressable style={styles.primaryBtn} onPress={() => setCreateOpen(true)}>
              <Ionicons name="camera" size={15} color={theme.primaryForeground} />
              <Text style={styles.primaryBtnText}>Lodge</Text>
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
    [summary, searchText, statusFilter, items.length, total, canCreate, error, styles, theme],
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
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeader}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footer}>
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={styles.footerText}>Loading more…</Text>
              </View>
            ) : items.length > 0 && page >= pages ? (
              <View style={styles.footer}>
                <Text style={styles.footerText}>End of list ({total} total)</Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="chatbox-ellipses-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>No complaints found</Text>
            </View>
          }
          contentContainerStyle={styles.listContent}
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
          updateCellsBatchingPeriod={50}
          windowSize={5}
          removeClippedSubviews
        />
      )}

      <RaiseComplaintModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          reloadAll();
        }}
      />

      <ComplaintDetailModal
        complaint={selected}
        canAssign={canManage}
        onClose={() => setSelected(null)}
        onChanged={reloadAll}
      />
    </View>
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
    listContent: { padding: 14, paddingBottom: 32 },
    headerWrap: { marginBottom: 10 },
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
    filterRow: { gap: 8, paddingBottom: 10 },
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
      gap: 5,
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
    cardTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: 10,
    },
    thumb: { width: 52, height: 52, borderRadius: 8, backgroundColor: theme.surfaceAlt },
    ticket: { fontSize: 11, fontWeight: "700", color: theme.primary },
    title: { fontSize: 15, fontWeight: "700", color: theme.text, marginTop: 2 },
    placeLine: { fontSize: 11, fontWeight: "600", color: theme.primary, marginTop: 2 },
    desc: { fontSize: 12, color: theme.textMuted, marginTop: 6, lineHeight: 17 },
    badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    badgeOk: { backgroundColor: theme.successSubtle },
    badgeDanger: { backgroundColor: theme.dangerSubtle },
    badgeWarn: { backgroundColor: theme.warningSubtle },
    badgeText: { fontSize: 10, fontWeight: "700" },
    metaGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
    metaPill: {
      fontSize: 11,
      color: theme.textMuted,
      backgroundColor: theme.surfaceAlt,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      overflow: "hidden",
    },
    urgentPill: { backgroundColor: theme.dangerSubtle, color: theme.danger, fontWeight: "700" },
    cardFooter: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    hint: { fontSize: 11, color: theme.textMuted },
    footer: {
      paddingVertical: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    footerText: { fontSize: 12, color: theme.textMuted },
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
  });
