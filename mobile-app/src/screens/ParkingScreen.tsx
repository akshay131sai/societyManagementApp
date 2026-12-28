import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { toastError } from "../services/toast";
import { ApiError, api } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type {
  Flat,
  Page,
  ParkingSlot,
  ParkingSummary,
  Principal,
  SlotType,
} from "../types";

const SLOT_TYPES: { value: SlotType; label: string }[] = [
  { value: "FOUR_WHEELER", label: "Four wheeler" },
  { value: "TWO_WHEELER", label: "Two wheeler" },
  { value: "VISITOR", label: "Visitor" },
  { value: "HANDICAPPED", label: "Accessible" },
];

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
  SLOT_TYPES.map((t) => [t.value, t.label]),
);

const PAGE_SIZE = 20;

function formatINR(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "₹0";
  return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

interface SlotCardProps {
  slot: ParkingSlot;
  canManage: boolean;
  onAllot: (slot: ParkingSlot) => void;
  onEdit: (slot: ParkingSlot) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}

const SlotCard = memo(function SlotCard({
  slot,
  canManage,
  onAllot,
  onEdit,
  theme,
  styles,
}: SlotCardProps) {
  const allotted = Boolean(slot.flat_id || slot.flat_number);
  const typeLabel = TYPE_LABELS[slot.slot_type] ?? slot.slot_type;
  const isTwoWheeler = slot.slot_type === "TWO_WHEELER";

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardTitleRow}>
          <View style={[styles.iconBadge, allotted ? styles.iconAllotted : styles.iconFree]}>
            <Ionicons
              name={isTwoWheeler ? "bicycle-outline" : "car-sport-outline"}
              size={20}
              color={allotted ? theme.success : theme.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.slotNumber}>{slot.slot_number}</Text>
            <Text style={styles.slotType}>{typeLabel}</Text>
          </View>
        </View>
        <View style={[styles.statusBadge, allotted ? styles.statusAllotted : styles.statusFree]}>
          <Text
            style={[
              styles.statusText,
              allotted ? styles.statusTextAllotted : styles.statusTextFree,
            ]}
          >
            {allotted ? "Allotted" : "Available"}
          </Text>
        </View>
      </View>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Allotted to</Text>
          <Text style={styles.metaValue}>
            {slot.flat_number ? `Flat ${slot.flat_number}` : "—"}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Level</Text>
          <Text style={styles.metaValue}>{slot.level || "—"}</Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Monthly charge</Text>
          <Text style={[styles.metaValue, styles.amount]}>{formatINR(slot.monthly_charge)}</Text>
        </View>
        {slot.is_covered !== undefined ? (
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Shelter</Text>
            <Text style={styles.metaValue}>{slot.is_covered ? "Covered" : "Open"}</Text>
          </View>
        ) : null}
      </View>

      {canManage ? (
        <View style={styles.cardActions}>
          <Pressable
            style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
            onPress={() => onEdit(slot)}
          >
            <Ionicons name="create-outline" size={16} color={theme.textMuted} />
            <Text style={styles.actionText}>Edit</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.actionBtn,
              styles.actionPrimary,
              pressed && styles.pressed,
            ]}
            onPress={() => onAllot(slot)}
          >
            <Ionicons
              name={allotted ? "swap-horizontal-outline" : "key-outline"}
              size={16}
              color={theme.primary}
            />
            <Text style={[styles.actionText, styles.actionPrimaryText]}>
              {allotted ? "Reallot / Release" : "Allot"}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

export function ParkingScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const canManage =
    principal.is_super_admin || principal.permissions.includes("parking.manage");

  const [items, setItems] = useState<ParkingSlot[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchText, setSearchText] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [unallottedOnly, setUnallottedOnly] = useState(false);

  const [summary, setSummary] = useState<ParkingSummary | null>(null);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [exporting, setExporting] = useState(false);

  // Modals
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<ParkingSlot | null>(null);
  const [allottingSlot, setAllottingSlot] = useState<ParkingSlot | null>(null);

  const fetchingRef = useRef(false);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadSummaryAndFlats = useCallback(async () => {
    if (!canManage) return;
    try {
      const [sum, flatPage] = await Promise.all([
        api.get<ParkingSummary>("/parking/summary"),
        api.get<Page<Flat>>("/flats", { limit: 100 }),
      ]);
      setSummary(sum);
      setFlats(flatPage.items ?? []);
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
        const res = await api.get<Page<ParkingSlot>>("/parking/slots", {
          page: targetPage,
          limit: PAGE_SIZE,
          q: debouncedQ || undefined,
          unallotted_only: unallottedOnly ? "true" : undefined,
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
        setError(e instanceof ApiError ? e.message : "Could not load parking slots.");
      } finally {
        fetchingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [debouncedQ, unallottedOnly],
  );

  useEffect(() => {
    void fetchPage(1, "reset");
  }, [fetchPage]);

  useEffect(() => {
    void loadSummaryAndFlats();
  }, [loadSummaryAndFlats]);

  const reloadAll = useCallback(() => {
    void fetchPage(1, "refresh");
    void loadSummaryAndFlats();
  }, [fetchPage, loadSummaryAndFlats]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || page >= pages) return;
    void fetchPage(page + 1, "append");
  }, [fetchPage, loading, loadingMore, refreshing, page, pages]);

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const all: ParkingSlot[] = [];
      let p = 1;
      while (true) {
        const res = await api.get<Page<ParkingSlot>>("/parking/slots", {
          page: p,
          limit: 100,
          q: debouncedQ || undefined,
          unallotted_only: unallottedOnly ? "true" : undefined,
        });
        all.push(...(res.items ?? []));
        const totalPages = res.pages ?? 1;
        if (p >= totalPages || (res.items ?? []).length === 0) break;
        p += 1;
      }
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header = "slot_number,slot_type,level,is_covered,monthly_charge,flat_number";
      const rows = all.map((s) =>
        [
          esc(s.slot_number),
          esc(s.slot_type),
          esc(s.level ?? ""),
          esc(s.is_covered ?? false),
          esc(s.monthly_charge),
          esc(s.flat_number ?? ""),
        ].join(","),
      );
      await Share.share({
        title: "parking-slots-export.csv",
        message: [header, ...rows].join("\n"),
      });
    } catch (e) {
      toastError("Export failed", e instanceof Error ? e.message : "Could not export slots.");
    } finally {
      setExporting(false);
    }
  }, [debouncedQ, unallottedOnly]);

  const handleOpenCreate = useCallback(() => {
    setEditingSlot(null);
    setSlotModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((slot: ParkingSlot) => {
    setEditingSlot(slot);
    setSlotModalOpen(true);
  }, []);

  const handleOpenAllot = useCallback((slot: ParkingSlot) => {
    setAllottingSlot(slot);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: ParkingSlot }) => (
      <SlotCard
        slot={item}
        canManage={canManage}
        onAllot={handleOpenAllot}
        onEdit={handleOpenEdit}
        theme={theme}
        styles={styles}
      />
    ),
    [canManage, handleOpenAllot, handleOpenEdit, theme, styles],
  );

  const keyExtractor = useCallback((item: ParkingSlot) => item.id, []);

  const listHeader = useMemo(
    () => (
      <View style={styles.headerWrap}>
        {canManage && summary ? (
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Total</Text>
              <Text style={styles.statValue}>{summary.total}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Allotted</Text>
              <Text style={[styles.statValue, { color: theme.success }]}>
                {summary.allotted}
              </Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Available</Text>
              <Text style={[styles.statValue, { color: theme.primary }]}>
                {summary.available}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={theme.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search slot, flat, level or type…"
              placeholderTextColor={theme.textMuted}
              value={searchText}
              onChangeText={setSearchText}
              autoCapitalize="none"
            />
            {searchText ? (
              <Pressable onPress={() => setSearchText("")}>
                <Ionicons name="close-circle" size={18} color={theme.textMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {canManage ? (
          <View style={styles.toolbarRow}>
            <Pressable
              style={[styles.filterChip, unallottedOnly && styles.filterChipActive]}
              onPress={() => setUnallottedOnly((v) => !v)}
            >
              <Ionicons
                name={unallottedOnly ? "checkmark-circle" : "ellipse-outline"}
                size={15}
                color={unallottedOnly ? theme.primaryForeground : theme.textMuted}
              />
              <Text
                style={[
                  styles.filterChipText,
                  unallottedOnly && styles.filterChipTextActive,
                ]}
              >
                Available only
              </Text>
            </Pressable>

            <View style={styles.toolbarRight}>
              <Pressable
                style={styles.secondaryBtn}
                onPress={() => void handleExport()}
                disabled={exporting}
              >
                <Ionicons name="download-outline" size={15} color={theme.text} />
                <Text style={styles.secondaryBtnText}>
                  {exporting ? "Exporting…" : "Export"}
                </Text>
              </Pressable>
              <Pressable style={styles.primaryBtn} onPress={handleOpenCreate}>
                <Ionicons name="add" size={16} color={theme.primaryForeground} />
                <Text style={styles.primaryBtnText}>Add slot</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Text style={styles.countText}>
          Showing {items.length} of {total} slot{total === 1 ? "" : "s"}
        </Text>
      </View>
    ),
    [
      canManage,
      summary,
      searchText,
      unallottedOnly,
      exporting,
      handleExport,
      handleOpenCreate,
      error,
      items.length,
      total,
      styles,
      theme,
    ],
  );

  const listFooter = useMemo(() => {
    if (loadingMore) {
      return (
        <View style={styles.footer}>
          <ActivityIndicator size="small" color={theme.primary} />
          <Text style={styles.footerText}>Loading more slots…</Text>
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
          <Text style={styles.footerText}>Loading parking slots…</Text>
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
              <Ionicons name="car-sport-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>No parking slots</Text>
              <Text style={styles.emptyHint}>
                {canManage
                  ? "Add the society's slots so they can be allotted to flats."
                  : "No slot has been allotted to your flat yet."}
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
        <>
          <SlotFormModal
            visible={slotModalOpen}
            editing={editingSlot}
            onClose={() => setSlotModalOpen(false)}
            onSaved={() => {
              setSlotModalOpen(false);
              reloadAll();
            }}
            theme={theme}
            styles={styles}
          />
          <AllotModal
            slot={allottingSlot}
            flats={flats}
            onClose={() => setAllottingSlot(null)}
            onSaved={() => {
              setAllottingSlot(null);
              reloadAll();
            }}
            theme={theme}
            styles={styles}
          />
        </>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Add / Edit Slot Modal                                                      */
/* -------------------------------------------------------------------------- */

function SlotFormModal({
  visible,
  editing,
  onClose,
  onSaved,
  theme,
  styles,
}: {
  visible: boolean;
  editing: ParkingSlot | null;
  onClose: () => void;
  onSaved: () => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [slotNumber, setSlotNumber] = useState("");
  const [slotType, setSlotType] = useState<SlotType>("FOUR_WHEELER");
  const [level, setLevel] = useState("");
  const [charge, setCharge] = useState("0");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (editing) {
      setSlotNumber(editing.slot_number);
      setSlotType((editing.slot_type as SlotType) || "FOUR_WHEELER");
      setLevel(editing.level ?? "");
      setCharge(String(editing.monthly_charge ?? "0"));
    } else {
      setSlotNumber("");
      setSlotType("FOUR_WHEELER");
      setLevel("");
      setCharge("0");
    }
    setError(null);
  }, [visible, editing]);

  const handleSave = async () => {
    if (!slotNumber.trim()) {
      setError("Enter a slot number.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        slot_number: slotNumber.trim(),
        slot_type: slotType,
        level: level.trim() || null,
        monthly_charge: charge.trim() || "0",
      };
      if (editing) {
        await api.patch(`/parking/slots/${editing.id}`, payload);
      } else {
        await api.post("/parking/slots", payload);
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save this slot.");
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
              {editing ? `Edit slot ${editing.slot_number}` : "Add a parking slot"}
            </Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 380 }}>
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Text style={styles.inputLabel}>Slot number *</Text>
            <TextInput
              style={styles.textInput}
              value={slotNumber}
              onChangeText={setSlotNumber}
              placeholder="B1-014"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.inputLabel}>Slot type</Text>
            <View style={styles.typeGrid}>
              {SLOT_TYPES.map((t) => {
                const selected = slotType === t.value;
                return (
                  <Pressable
                    key={t.value}
                    style={[styles.typeChip, selected && styles.typeChipSelected]}
                    onPress={() => setSlotType(t.value)}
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

            <Text style={styles.inputLabel}>Level (optional)</Text>
            <TextInput
              style={styles.textInput}
              value={level}
              onChangeText={setLevel}
              placeholder="Basement 1"
              placeholderTextColor={theme.textMuted}
            />

            <Text style={styles.inputLabel}>Monthly charge (₹)</Text>
            <TextInput
              style={styles.textInput}
              value={charge}
              onChangeText={setCharge}
              keyboardType="decimal-pad"
              placeholder="0"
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
                <Text style={styles.submitBtnText}>{editing ? "Save" : "Add slot"}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Allot / Reallot / Release Modal                                            */
/* -------------------------------------------------------------------------- */

function AllotModal({
  slot,
  flats,
  onClose,
  onSaved,
  theme,
  styles,
}: {
  slot: ParkingSlot | null;
  flats: Flat[];
  onClose: () => void;
  onSaved: () => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [selectedFlatId, setSelectedFlatId] = useState<string>("");
  const [flatSearch, setFlatSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedFlatId(slot?.flat_id ?? "");
    setFlatSearch("");
    setError(null);
  }, [slot]);

  const filteredFlats = useMemo(() => {
    const q = flatSearch.trim().toLowerCase();
    if (!q) return flats;
    return flats.filter((f) => f.flat_number.toLowerCase().includes(q));
  }, [flats, flatSearch]);

  const saveAllotment = async (nextFlatId: string | null) => {
    if (!slot) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/parking/slots/${slot.id}/allotment`, { flat_id: nextFlatId });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not update allotment.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={slot !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {slot ? `Allot Slot ${slot.slot_number}` : "Allotment"}
            </Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={[styles.searchBox, { marginBottom: 10 }]}>
            <Ionicons name="search-outline" size={16} color={theme.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search flat number…"
              placeholderTextColor={theme.textMuted}
              value={flatSearch}
              onChangeText={setFlatSearch}
            />
          </View>

          <FlatList
            data={filteredFlats}
            keyExtractor={(f) => f.id}
            style={{ maxHeight: 260 }}
            initialNumToRender={12}
            windowSize={5}
            renderItem={({ item }) => {
              const selected = selectedFlatId === item.id;
              return (
                <Pressable
                  style={[styles.flatRow, selected && styles.flatRowSelected]}
                  onPress={() => setSelectedFlatId(item.id)}
                >
                  <Text style={[styles.flatRowText, selected && styles.flatRowTextSelected]}>
                    Flat {item.flat_number}
                    {item.flat_type ? ` · ${item.flat_type}` : ""}
                  </Text>
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={18} color={theme.primary} />
                  ) : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <Text style={[styles.emptyHint, { paddingVertical: 16 }]}>No flats match.</Text>
            }
          />

          <View style={styles.modalFooter}>
            {slot?.flat_id ? (
              <Pressable
                style={styles.releaseBtn}
                disabled={saving}
                onPress={() => void saveAllotment(null)}
              >
                <Text style={styles.releaseBtnText}>Release</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.submitBtn, (!selectedFlatId || saving) && { opacity: 0.5 }]}
              disabled={!selectedFlatId || saving}
              onPress={() => void saveAllotment(selectedFlatId)}
            >
              {saving ? (
                <ActivityIndicator color={theme.primaryForeground} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Allot</Text>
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
    searchRow: { marginBottom: 10 },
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
    },
    searchInput: { flex: 1, fontSize: 14, color: theme.text },
    toolbarRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      marginBottom: 10,
    },
    toolbarRight: { flexDirection: "row", alignItems: "center", gap: 8 },
    filterChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    filterChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    filterChipText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    filterChipTextActive: { color: theme.primaryForeground },
    secondaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: Math.max(6, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    secondaryBtnText: { fontSize: 12, fontWeight: "600", color: theme.text },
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
    countText: { fontSize: 12, color: theme.textMuted, marginBottom: 4 },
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
      alignItems: "center",
      justifyContent: "center",
    },
    iconAllotted: { backgroundColor: theme.successSubtle },
    iconFree: { backgroundColor: theme.primarySubtle },
    slotNumber: { fontSize: 16, fontWeight: "700", color: theme.text },
    slotType: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusAllotted: { backgroundColor: theme.successSubtle },
    statusFree: { backgroundColor: theme.primarySubtle },
    statusText: { fontSize: 11, fontWeight: "700" },
    statusTextAllotted: { color: theme.success },
    statusTextFree: { color: theme.primary },
    metaGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      rowGap: 8,
    },
    metaItem: { width: "50%" },
    metaLabel: { fontSize: 11, color: theme.textMuted },
    metaValue: { fontSize: 13, fontWeight: "600", color: theme.text, marginTop: 1 },
    amount: { color: theme.primary },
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
    actionPrimary: { borderColor: theme.primary, backgroundColor: theme.primarySubtle },
    actionText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    actionPrimaryText: { color: theme.primary },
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
      maxHeight: "85%",
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14,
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
    typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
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
    flatRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 11,
      paddingHorizontal: 12,
      borderRadius: Math.max(6, theme.radius - 4),
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    flatRowSelected: { backgroundColor: theme.primarySubtle },
    flatRowText: { fontSize: 14, color: theme.text, fontWeight: "500" },
    flatRowTextSelected: { color: theme.primary, fontWeight: "700" },
    modalFooter: {
      flexDirection: "row",
      justifyContent: "flex-end",
      alignItems: "center",
      gap: 8,
      marginTop: 16,
    },
    releaseBtn: {
      marginRight: "auto",
      paddingHorizontal: 14,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.danger,
      alignItems: "center",
      justifyContent: "center",
    },
    releaseBtnText: { color: theme.danger, fontSize: 13, fontWeight: "600" },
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
