import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { toastError, toastSuccess } from "../services/toast";
import { ApiError, api } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Page, Principal } from "../types";

interface Amenity {
  id: string;
  name: string;
  description?: string | null;
  location?: string | null;
  capacity?: number | null;
  opens_at?: string | null;
  closes_at?: string | null;
  booking_charge?: number | string;
  upcoming_bookings?: number;
  rules?: string | null;
}

const PAGE_SIZE = 20;

const AmenityCard = memo(function AmenityCard({
  item,
  onBook,
  theme,
  styles,
}: {
  item: Amenity;
  onBook: (a: Amenity) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.iconBadge}>
          <Ionicons name="leaf-outline" size={20} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{item.name}</Text>
          {item.location ? <Text style={styles.sub}>{item.location}</Text> : null}
        </View>
        <Text style={styles.charge}>₹{Number(item.booking_charge ?? 0)}</Text>
      </View>
      {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}
      <View style={styles.metaRow}>
        {item.opens_at && item.closes_at ? (
          <Text style={styles.pill}>
            {item.opens_at.slice(0, 5)} – {item.closes_at.slice(0, 5)}
          </Text>
        ) : null}
        {item.capacity ? <Text style={styles.pill}>Cap: {item.capacity}</Text> : null}
        <Text style={styles.pill}>{item.upcoming_bookings ?? 0} upcoming</Text>
      </View>
      <Pressable style={styles.bookBtn} onPress={() => onBook(item)}>
        <Text style={styles.bookBtnText}>Book slot</Text>
      </Pressable>
    </View>
  );
});

export function AmenitiesScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [items, setItems] = useState<Amenity[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [bookingAmenity, setBookingAmenity] = useState<Amenity | null>(null);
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
        const res = await api.get<Page<Amenity>>("/amenities", {
          page: targetPage,
          limit: PAGE_SIZE,
          q: debouncedQ || undefined,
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
        setError(e instanceof ApiError ? e.message : "Could not load amenities.");
      } finally {
        fetchingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [debouncedQ],
  );

  useEffect(() => {
    void fetchPage(1, "reset");
  }, [fetchPage]);

  const reload = useCallback(() => void fetchPage(1, "refresh"), [fetchPage]);
  const loadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || page >= pages) return;
    void fetchPage(page + 1, "append");
  }, [fetchPage, loading, loadingMore, refreshing, page, pages]);

  const listHeader = useMemo(
    () => (
      <View style={{ marginBottom: 10 }}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search amenity or location…"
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
        <Text style={styles.countText}>
          Showing {items.length} of {total}
        </Text>
      </View>
    ),
    [searchText, items.length, total, styles, theme.textMuted],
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
            <AmenityCard item={item} onBook={setBookingAmenity} theme={theme} styles={styles} />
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
              <Ionicons name="leaf-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>{error ?? "No amenities found"}</Text>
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

      <BookModal
        amenity={bookingAmenity}
        defaultFlatId={principal.flat_ids[0]}
        onClose={() => setBookingAmenity(null)}
        onBooked={() => {
          setBookingAmenity(null);
          reload();
        }}
        theme={theme}
        styles={styles}
      />
    </View>
  );
}

function BookModal({
  amenity,
  defaultFlatId,
  onClose,
  onBooked,
  theme,
  styles,
}: {
  amenity: Amenity | null;
  defaultFlatId?: string;
  onClose: () => void;
  onBooked: () => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [saving, setSaving] = useState(false);

  if (!amenity) return null;

  const submit = async () => {
    setSaving(true);
    try {
      await api.post("/amenities/bookings", {
        amenity_id: amenity.id,
        flat_id: defaultFlatId || undefined,
        booking_date: date.trim(),
        start_time: startTime.trim(),
        end_time: endTime.trim(),
      });
      toastSuccess("Booked", `Request sent for ${amenity.name}.`);
      onBooked();
    } catch (e) {
      toastError("Could not book", e instanceof ApiError ? e.message : "Slot unavailable.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Book {amenity.name}</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>
          <Text style={styles.inputLabel}>Date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.textInput}
            value={date}
            onChangeText={setDate}
            placeholder="2026-12-30"
            placeholderTextColor={theme.textMuted}
          />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Start (HH:MM)</Text>
              <TextInput
                style={styles.textInput}
                value={startTime}
                onChangeText={setStartTime}
                placeholder="10:00"
                placeholderTextColor={theme.textMuted}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>End (HH:MM)</Text>
              <TextInput
                style={styles.textInput}
                value={endTime}
                onChangeText={setEndTime}
                placeholder="11:00"
                placeholderTextColor={theme.textMuted}
              />
            </View>
          </View>
          <View style={styles.modalFooter}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.submitBtn} disabled={saving} onPress={() => void submit()}>
              {saving ? (
                <ActivityIndicator color={theme.primaryForeground} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Confirm</Text>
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
      marginBottom: 8,
    },
    searchInput: { flex: 1, fontSize: 14, color: theme.text },
    countText: { fontSize: 12, color: theme.textMuted },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
    iconBadge: {
      width: 40,
      height: 40,
      borderRadius: Math.max(8, theme.radius - 2),
      backgroundColor: theme.primarySubtle,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { fontSize: 15, fontWeight: "700", color: theme.text },
    sub: { fontSize: 12, color: theme.textMuted },
    charge: { fontSize: 15, fontWeight: "700", color: theme.primary },
    desc: { fontSize: 12, color: theme.textMuted, marginTop: 8 },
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
    bookBtn: {
      marginTop: 12,
      height: 38,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    bookBtnText: { color: theme.primaryForeground, fontSize: 13, fontWeight: "700" },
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
