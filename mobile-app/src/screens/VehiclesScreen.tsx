import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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

import { ApiError, api } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Flat, Page, ParkingSlot, Principal, Vehicle, VehicleType } from "../types";

const VEHICLE_TYPES: { value: VehicleType; label: string }[] = [
  { value: "FOUR_WHEELER", label: "Four wheeler" },
  { value: "TWO_WHEELER", label: "Two wheeler" },
  { value: "BICYCLE", label: "Bicycle" },
  { value: "OTHER", label: "Other" },
];

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
  VEHICLE_TYPES.map((t) => [t.value, t.label]),
);

const PAGE_SIZE = 20;

function formatShortDate(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

interface VehicleCardProps {
  vehicle: Vehicle;
  canManage: boolean;
  onEdit: (v: Vehicle) => void;
  onRemove: (v: Vehicle) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}

const VehicleCard = memo(function VehicleCard({
  vehicle,
  canManage,
  onEdit,
  onRemove,
  theme,
  styles,
}: VehicleCardProps) {
  const typeLabel = TYPE_LABELS[vehicle.vehicle_type] ?? vehicle.vehicle_type;
  const iconName: keyof typeof Ionicons.glyphMap =
    vehicle.vehicle_type === "TWO_WHEELER" || vehicle.vehicle_type === "BICYCLE"
      ? "bicycle-outline"
      : "car-outline";
  const details = [vehicle.make, vehicle.model, vehicle.color].filter(Boolean).join(" · ") || "—";

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardTitleRow}>
          <View style={styles.iconBadge}>
            <Ionicons name={iconName} size={20} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.plate}>{vehicle.registration_number.toUpperCase()}</Text>
            <Text style={styles.subText}>{details}</Text>
          </View>
        </View>
        <View style={styles.typeBadge}>
          <Text style={styles.typeBadgeText}>{typeLabel}</Text>
        </View>
      </View>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Flat</Text>
          <Text style={styles.metaValue}>
            {vehicle.flat_number ? `Flat ${vehicle.flat_number}` : "—"}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Parking slot</Text>
          <Text style={styles.metaValue}>{vehicle.parking_slot_number || "—"}</Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Added</Text>
          <Text style={styles.metaValue}>{formatShortDate(vehicle.created_at)}</Text>
        </View>
      </View>

      {canManage ? (
        <View style={styles.cardActions}>
          <Pressable
            style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
            onPress={() => onEdit(vehicle)}
          >
            <Ionicons name="create-outline" size={16} color={theme.textMuted} />
            <Text style={styles.actionText}>Edit</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.actionBtn,
              styles.actionDanger,
              pressed && styles.pressed,
            ]}
            onPress={() => onRemove(vehicle)}
          >
            <Ionicons name="trash-outline" size={16} color={theme.danger} />
            <Text style={[styles.actionText, styles.actionDangerText]}>Remove</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

export function VehiclesScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const canManage =
    principal.is_super_admin || principal.permissions.includes("vehicle.manage");

  const [items, setItems] = useState<Vehicle[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchText, setSearchText] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("");

  const [flats, setFlats] = useState<Flat[]>([]);
  const [slots, setSlots] = useState<ParkingSlot[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);

  const fetchingRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadRefs = useCallback(async () => {
    if (!canManage) return;
    try {
      const [flatPage, slotPage] = await Promise.all([
        api.get<Page<Flat>>("/flats", { limit: 100 }),
        api.get<Page<ParkingSlot>>("/parking/slots", { limit: 100 }),
      ]);
      setFlats(flatPage.items ?? []);
      setSlots(slotPage.items ?? []);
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
        const res = await api.get<Page<Vehicle>>("/vehicles", {
          page: targetPage,
          limit: PAGE_SIZE,
          q: debouncedQ || undefined,
          vehicle_type: typeFilter || undefined,
        });
        const newItems = res.items ?? [];
        setPage(res.page ?? targetPage);
        setTotal(res.total ?? newItems.length);
        setPages(res.pages ?? Math.max(1, Math.ceil((res.total ?? newItems.length) / PAGE_SIZE)));
        setItems((prev) => {
          if (mode !== "append") return newItems;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...newItems.filter((x) => !seen.has(x.id))];
        });
        setError(null);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Could not load vehicles.");
      } finally {
        fetchingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [debouncedQ, typeFilter],
  );

  useEffect(() => {
    void fetchPage(1, "reset");
  }, [fetchPage]);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs]);

  const reloadAll = useCallback(() => {
    void fetchPage(1, "refresh");
    void loadRefs();
  }, [fetchPage, loadRefs]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || page >= pages) return;
    void fetchPage(page + 1, "append");
  }, [fetchPage, loading, loadingMore, refreshing, page, pages]);

  const counts = useMemo(() => {
    return {
      four: items.filter((v) => v.vehicle_type === "FOUR_WHEELER").length,
      two: items.filter((v) => v.vehicle_type === "TWO_WHEELER").length,
    };
  }, [items]);

  const handleAdd = useCallback(() => {
    setEditing(null);
    setModalOpen(true);
  }, []);

  const handleEdit = useCallback((v: Vehicle) => {
    setEditing(v);
    setModalOpen(true);
  }, []);

  const handleRemove = useCallback(
    (v: Vehicle) => {
      Alert.alert(
        "Remove this vehicle?",
        `${v.registration_number} will no longer be linked to ${v.flat_number ?? "this flat"}. Its registration becomes available again.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () => {
              void (async () => {
                try {
                  await api.delete(`/vehicles/${v.id}`);
                  reloadAll();
                } catch (e) {
                  Alert.alert(
                    "Could not remove",
                    e instanceof ApiError ? e.message : "Please try again.",
                  );
                }
              })();
            },
          },
        ],
      );
    },
    [reloadAll],
  );

  const renderItem = useCallback(
    ({ item }: { item: Vehicle }) => (
      <VehicleCard
        vehicle={item}
        canManage={canManage}
        onEdit={handleEdit}
        onRemove={handleRemove}
        theme={theme}
        styles={styles}
      />
    ),
    [canManage, handleEdit, handleRemove, theme, styles],
  );

  const keyExtractor = useCallback((item: Vehicle) => item.id, []);

  const listHeader = useMemo(
    () => (
      <View style={styles.headerWrap}>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Registered</Text>
            <Text style={styles.statValue}>{total}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>4-Wheelers</Text>
            <Text style={[styles.statValue, { color: theme.primary }]}>{counts.four}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>2-Wheelers</Text>
            <Text style={[styles.statValue, { color: theme.success }]}>{counts.two}</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search plate, flat, make or model…"
            placeholderTextColor={theme.textMuted}
            value={searchText}
            onChangeText={setSearchText}
            autoCapitalize="characters"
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
          {[{ value: "", label: "All types" }, ...VEHICLE_TYPES].map((t) => {
            const active = typeFilter === t.value;
            return (
              <Pressable
                key={t.value || "ALL"}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setTypeFilter(t.value)}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.metaBar}>
          <Text style={styles.countText}>
            Showing {items.length} of {total} vehicle{total === 1 ? "" : "s"}
          </Text>
          {canManage ? (
            <Pressable style={styles.primaryBtn} onPress={handleAdd}>
              <Ionicons name="add" size={16} color={theme.primaryForeground} />
              <Text style={styles.primaryBtnText}>Register</Text>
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
    [total, counts, searchText, typeFilter, items.length, canManage, handleAdd, error, styles, theme],
  );

  const listFooter = useMemo(() => {
    if (loadingMore) {
      return (
        <View style={styles.footer}>
          <ActivityIndicator size="small" color={theme.primary} />
          <Text style={styles.footerText}>Loading more vehicles…</Text>
        </View>
      );
    }
    if (!loading && items.length > 0 && page >= pages) {
      return (
        <View style={styles.footer}>
          <Text style={styles.footerText}>End of list ({total} total)</Text>
        </View>
      );
    }
    return <View style={{ height: 24 }} />;
  }, [loadingMore, loading, items.length, page, pages, total, styles, theme]);

  return (
    <View style={styles.root}>
      {loading && items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.footerText}>Loading vehicles…</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ListHeaderComponent={listHeader}
          ListFooterComponent={listFooter}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="car-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>No vehicles registered</Text>
              <Text style={styles.emptyHint}>
                {canManage
                  ? "Register a vehicle so the gate can match a plate to a flat."
                  : "No vehicle has been registered against your flat yet."}
              </Text>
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
          // Virtualization settings
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          updateCellsBatchingPeriod={50}
          windowSize={5}
          removeClippedSubviews
        />
      )}

      {canManage ? (
        <VehicleFormModal
          visible={modalOpen}
          editing={editing}
          flats={flats}
          slots={slots}
          defaultFlatId={principal.flat_ids[0] ?? ""}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setModalOpen(false);
            reloadAll();
          }}
          theme={theme}
          styles={styles}
        />
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Register / Edit Vehicle Modal                                              */
/* -------------------------------------------------------------------------- */

function VehicleFormModal({
  visible,
  editing,
  flats,
  slots,
  defaultFlatId,
  onClose,
  onSaved,
  theme,
  styles,
}: {
  visible: boolean;
  editing: Vehicle | null;
  flats: Flat[];
  slots: ParkingSlot[];
  defaultFlatId: string;
  onClose: () => void;
  onSaved: () => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [flatId, setFlatId] = useState("");
  const [registration, setRegistration] = useState("");
  const [type, setType] = useState<VehicleType>("FOUR_WHEELER");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [color, setColor] = useState("");
  const [slotId, setSlotId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (editing) {
      setFlatId(editing.flat_id);
      setRegistration(editing.registration_number);
      setType((editing.vehicle_type as VehicleType) || "FOUR_WHEELER");
      setMake(editing.make ?? "");
      setModel(editing.model ?? "");
      setColor(editing.color ?? "");
      setSlotId(editing.parking_slot_id ?? "");
    } else {
      setFlatId(defaultFlatId || flats[0]?.id || "");
      setRegistration("");
      setType("FOUR_WHEELER");
      setMake("");
      setModel("");
      setColor("");
      setSlotId("");
    }
    setError(null);
  }, [visible, editing, defaultFlatId, flats]);

  const usableSlots = useMemo(
    () => slots.filter((s) => !s.flat_id || s.flat_id === flatId),
    [slots, flatId],
  );

  const handleSave = async () => {
    if (!editing && (!flatId || registration.trim().length < 4)) {
      setError("Select a flat and enter a valid registration number.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await api.patch(`/vehicles/${editing.id}`, {
          vehicle_type: type,
          make: make.trim() || null,
          model: model.trim() || null,
          color: color.trim() || null,
          parking_slot_id: slotId || null,
        });
      } else {
        await api.post("/vehicles", {
          flat_id: flatId,
          registration_number: registration.trim().toUpperCase(),
          vehicle_type: type,
          make: make.trim() || null,
          model: model.trim() || null,
          color: color.trim() || null,
          parking_slot_id: slotId || null,
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save this vehicle.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editing ? `Edit ${editing.registration_number}` : "Register a vehicle"}
            </Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 420 }}>
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {!editing ? (
              <>
                <Text style={styles.inputLabel}>Flat *</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.pickerRow}
                >
                  {flats.slice(0, 40).map((f) => {
                    const selected = flatId === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        style={[styles.typeChip, selected && styles.typeChipSelected]}
                        onPress={() => setFlatId(f.id)}
                      >
                        <Text
                          style={[
                            styles.typeChipText,
                            selected && styles.typeChipTextSelected,
                          ]}
                        >
                          {f.flat_number}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Text style={styles.inputLabel}>Registration number *</Text>
                <TextInput
                  style={[styles.textInput, styles.plateInput]}
                  value={registration}
                  onChangeText={(t) => setRegistration(t.toUpperCase())}
                  placeholder="MH 12 AB 3456"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="characters"
                />
              </>
            ) : null}

            <Text style={styles.inputLabel}>Type</Text>
            <View style={styles.typeGrid}>
              {VEHICLE_TYPES.map((t) => {
                const selected = type === t.value;
                return (
                  <Pressable
                    key={t.value}
                    style={[styles.typeChip, selected && styles.typeChipSelected]}
                    onPress={() => setType(t.value)}
                  >
                    <Text
                      style={[
                        styles.typeChipText,
                        selected && styles.typeChipTextSelected,
                      ]}
                    >
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.inputLabel}>Parking slot (optional)</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pickerRow}
            >
              <Pressable
                style={[styles.typeChip, !slotId && styles.typeChipSelected]}
                onPress={() => setSlotId("")}
              >
                <Text style={[styles.typeChipText, !slotId && styles.typeChipTextSelected]}>
                  No slot
                </Text>
              </Pressable>
              {usableSlots.map((s) => {
                const selected = slotId === s.id;
                return (
                  <Pressable
                    key={s.id}
                    style={[styles.typeChip, selected && styles.typeChipSelected]}
                    onPress={() => setSlotId(s.id)}
                  >
                    <Text
                      style={[styles.typeChipText, selected && styles.typeChipTextSelected]}
                    >
                      {s.slot_number}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.inputLabel}>Make (optional)</Text>
            <TextInput
              style={styles.textInput}
              value={make}
              onChangeText={setMake}
              placeholder="Hyundai"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.inputLabel}>Model (optional)</Text>
            <TextInput
              style={styles.textInput}
              value={model}
              onChangeText={setModel}
              placeholder="Creta"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.inputLabel}>Colour (optional)</Text>
            <TextInput
              style={styles.textInput}
              value={color}
              onChangeText={setColor}
              placeholder="White"
              placeholderTextColor={theme.textMuted}
            />
          </ScrollView>

          <View style={styles.modalFooter}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.submitBtn, saving && { opacity: 0.6 }]}
              onPress={() => void handleSave()}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={theme.primaryForeground} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>{editing ? "Save" : "Register"}</Text>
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
    center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: theme.background },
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
    statLabel: { fontSize: 11, color: theme.textMuted, fontWeight: "500" },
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
    filterChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    filterChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    filterChipText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    filterChipTextActive: { color: theme.primaryForeground },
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
    cardTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    cardTitleRow: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
    iconBadge: {
      width: 40,
      height: 40,
      borderRadius: Math.max(8, theme.radius - 2),
      backgroundColor: theme.primarySubtle,
      alignItems: "center",
      justifyContent: "center",
    },
    plate: { fontSize: 15, fontWeight: "700", color: theme.text, letterSpacing: 0.6 },
    subText: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
    typeBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: theme.primarySubtle,
    },
    typeBadgeText: { fontSize: 11, fontWeight: "700", color: theme.primary },
    metaGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      rowGap: 8,
    },
    metaItem: { width: "33.33%" },
    metaLabel: { fontSize: 11, color: theme.textMuted },
    metaValue: { fontSize: 12, fontWeight: "600", color: theme.text, marginTop: 1 },
    cardActions: {
      flexDirection: "row",
      gap: 8,
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    actionBtn: {
      flex: 1,
      height: 36,
      borderRadius: Math.max(6, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.surface,
    },
    actionDanger: { borderColor: theme.danger, backgroundColor: theme.dangerSubtle },
    actionText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    actionDangerText: { color: theme.danger },
    pressed: { opacity: 0.75 },
    footer: {
      paddingVertical: 16,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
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
    emptyHint: { fontSize: 12, color: theme.textMuted, textAlign: "center" },
    errorBox: {
      backgroundColor: theme.dangerSubtle,
      borderRadius: Math.max(6, theme.radius - 4),
      padding: 10,
      marginBottom: 10,
    },
    errorText: { fontSize: 12, color: theme.danger },
    modalBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "flex-end",
    },
    modalSheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      maxHeight: "88%",
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text },
    inputLabel: {
      fontSize: 12,
      fontWeight: "600",
      color: theme.text,
      marginTop: 10,
      marginBottom: 5,
    },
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
    plateInput: { fontWeight: "700", letterSpacing: 1 },
    typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    pickerRow: { gap: 8, paddingVertical: 2 },
    typeChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: Math.max(6, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surfaceAlt,
    },
    typeChipSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
    typeChipText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    typeChipTextSelected: { color: theme.primaryForeground },
    modalFooter: {
      flexDirection: "row",
      justifyContent: "flex-end",
      alignItems: "center",
      gap: 8,
      marginTop: 16,
    },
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
