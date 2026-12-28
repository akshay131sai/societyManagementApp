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
import { showConfirm } from "../services/confirm";

interface Notice {
  id: string;
  title: string;
  body?: string | null;
  category?: string;
  is_pinned?: boolean;
  is_published?: boolean;
  read_count?: number;
  created_at?: string | null;
}

const CATEGORIES = ["", "GENERAL", "MAINTENANCE", "EVENT", "EMERGENCY", "MEETING"];
const PAGE_SIZE = 20;

const NoticeCard = memo(function NoticeCard({
  item,
  canManage,
  onDelete,
  onRead,
  theme,
  styles,
}: {
  item: Notice;
  canManage: boolean;
  onDelete: (n: Notice) => void;
  onRead: (n: Notice) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <Pressable style={[styles.card, item.is_pinned && styles.pinnedCard]} onPress={() => onRead(item)}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
          {item.is_pinned ? <Ionicons name="pin" size={14} color={theme.primary} /> : null}
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
        </View>
        {item.category ? <Text style={styles.catBadge}>{item.category}</Text> : null}
      </View>
      {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
      <View style={styles.cardFooter}>
        <Text style={styles.meta}>
          {item.created_at ? item.created_at.slice(0, 10) : ""}
          {item.read_count !== undefined ? ` · ${item.read_count} read` : ""}
        </Text>
        {canManage ? (
          <Pressable onPress={() => onDelete(item)} style={styles.deleteBtn}>
            <Ionicons name="trash-outline" size={15} color={theme.danger} />
            <Text style={{ fontSize: 11, color: theme.danger, fontWeight: "600" }}>Delete</Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
});

export function NoticesScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const canManage =
    principal.is_super_admin || principal.permissions.includes("notice.manage");

  const [items, setItems] = useState<Notice[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [category, setCategory] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetchingRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const fetchPage = useCallback(
    async (targetPage: number, mode: "reset" | "append" | "refresh") => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      if (mode === "reset") setLoading(true);
      if (mode === "append") setLoadingMore(true);
      if (mode === "refresh") setRefreshing(true);
      try {
        const res = await api.get<Page<Notice>>("/notices", {
          page: targetPage,
          limit: PAGE_SIZE,
          q: debouncedQ || undefined,
          category: category || undefined,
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
        setError(e instanceof ApiError ? e.message : "Could not load notices.");
      } finally {
        fetchingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [debouncedQ, category],
  );

  useEffect(() => {
    void fetchPage(1, "reset");
  }, [fetchPage]);

  const reload = useCallback(() => void fetchPage(1, "refresh"), [fetchPage]);
  const loadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || page >= pages) return;
    void fetchPage(page + 1, "append");
  }, [fetchPage, loading, loadingMore, refreshing, page, pages]);

  const handleDelete = useCallback(
    (n: Notice) => {
      showConfirm({
        title: "Delete notice?",
        message: n.title,
        confirmText: "Delete",
        destructive: true,
        onConfirm: () => {
          void (async () => {
            try {
              await api.delete(`/notices/${n.id}`);
              reload();
            } catch (e) {
              toastError("Error", e instanceof ApiError ? e.message : "Could not delete notice.");
            }
          })();
        },
      });
    },
    [reload],
  );

  const handleRead = useCallback((n: Notice) => {
    api.post(`/notices/${n.id}/read`, {}).catch(() => undefined);
  }, []);

  const listHeader = useMemo(
    () => (
      <View style={{ marginBottom: 10 }}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search notices…"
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
          {CATEGORIES.map((c) => (
            <Pressable
              key={c || "ALL"}
              style={[styles.chip, category === c && styles.chipSelected]}
              onPress={() => setCategory(c)}
            >
              <Text style={[styles.chipText, category === c && styles.chipTextSelected]}>
                {c || "All"}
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
              <Text style={styles.primaryBtnText}>Post notice</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    ),
    [searchText, category, items.length, total, canManage, styles, theme],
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
            <NoticeCard
              item={item}
              canManage={canManage}
              onDelete={handleDelete}
              onRead={handleRead}
              theme={theme}
              styles={styles}
            />
          )}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeader}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator style={{ padding: 16 }} color={theme.primary} />
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="megaphone-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>{error ?? "No notices"}</Text>
            </View>
          }
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={reload}
              colors={[theme.primary]}
              tintColor={theme.primary}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews
        />
      )}

      <CreateNoticeModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          reload();
        }}
        theme={theme}
        styles={styles}
      />
    </View>
  );
}

function CreateNoticeModal({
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
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle("");
    setBody("");
    setCategory("GENERAL");
    setPinned(false);
  }, [visible]);

  const submit = async () => {
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      await api.post("/notices", {
        title: title.trim(),
        body: body.trim(),
        category,
        is_pinned: pinned,
        publish_now: true,
      });
      onSaved();
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not post notice.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Post a notice</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>
          <Text style={styles.inputLabel}>Title *</Text>
          <TextInput
            style={styles.textInput}
            value={title}
            onChangeText={setTitle}
            placeholder="Water tank cleaning"
            placeholderTextColor={theme.textMuted}
          />
          <Text style={styles.inputLabel}>Category</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {CATEGORIES.filter(Boolean).map((c) => (
              <Pressable
                key={c}
                style={[styles.chip, category === c && styles.chipSelected]}
                onPress={() => setCategory(c)}
              >
                <Text style={[styles.chipText, category === c && styles.chipTextSelected]}>
                  {c}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={styles.inputLabel}>Message *</Text>
          <TextInput
            style={[styles.textInput, { height: 96, textAlignVertical: "top", paddingTop: 10 }]}
            multiline
            value={body}
            onChangeText={setBody}
            placeholder="Announcement details…"
            placeholderTextColor={theme.textMuted}
          />
          <Pressable
            style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}
            onPress={() => setPinned((p) => !p)}
          >
            <Ionicons
              name={pinned ? "checkbox" : "square-outline"}
              size={20}
              color={theme.primary}
            />
            <Text style={{ fontSize: 13, color: theme.text }}>Pin to top</Text>
          </Pressable>
          <View style={styles.modalFooter}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.submitBtn} disabled={saving} onPress={() => void submit()}>
              {saving ? (
                <ActivityIndicator color={theme.primaryForeground} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Publish</Text>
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
    pinnedCard: { borderColor: theme.primary },
    cardTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 8,
      alignItems: "flex-start",
    },
    title: { fontSize: 15, fontWeight: "700", color: theme.text, flex: 1 },
    catBadge: {
      fontSize: 10,
      fontWeight: "700",
      color: theme.warning,
      backgroundColor: theme.warningSubtle,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      overflow: "hidden",
    },
    body: { fontSize: 13, color: theme.textMuted, marginTop: 8, lineHeight: 19 },
    cardFooter: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    meta: { fontSize: 11, color: theme.textMuted },
    deleteBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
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
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalSheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      maxHeight: "88%",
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
