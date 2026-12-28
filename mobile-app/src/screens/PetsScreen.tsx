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
import type { Flat, Page, Pet, PetType, Principal } from "../types";
import { showConfirm } from "../services/confirm";

const PET_TYPES: { value: PetType; label: string }[] = [
  { value: "DOG", label: "Dog" },
  { value: "CAT", label: "Cat" },
  { value: "BIRD", label: "Bird" },
  { value: "OTHER", label: "Other" },
];

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
  PET_TYPES.map((t) => [t.value, t.label]),
);
const PAGE_SIZE = 20;

function formatINR(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "₹0";
  return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

const PetCard = memo(function PetCard({
  pet,
  canManage,
  onEdit,
  onRemove,
  theme,
  styles,
}: {
  pet: Pet;
  canManage: boolean;
  onEdit: (p: Pet) => void;
  onRemove: (p: Pet) => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const typeLabel = TYPE_LABELS[pet.pet_type] ?? pet.pet_type;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardTitleRow}>
          <View style={styles.iconBadge}>
            <Ionicons name="paw-outline" size={20} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{pet.name}</Text>
            <Text style={styles.subText}>
              {typeLabel}
              {pet.breed ? ` · ${pet.breed}` : ""}
            </Text>
          </View>
        </View>
        <View style={[styles.badge, pet.vaccination_due ? styles.badgeDanger : styles.badgeOk]}>
          <Text
            style={[
              styles.badgeText,
              pet.vaccination_due ? styles.badgeDangerText : styles.badgeOkText,
            ]}
          >
            {pet.vaccination_due ? "Vaccine due" : "Vaccinated"}
          </Text>
        </View>
      </View>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Flat</Text>
          <Text style={styles.metaValue}>{pet.flat_number ? `Flat ${pet.flat_number}` : "—"}</Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Vaccine expiry</Text>
          <Text style={styles.metaValue}>{pet.vaccination_expiry || "—"}</Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Monthly fee</Text>
          <Text style={[styles.metaValue, { color: theme.primary }]}>
            {formatINR(pet.monthly_fee)}
          </Text>
        </View>
        {pet.registration_number ? (
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Reg #</Text>
            <Text style={styles.metaValue}>{pet.registration_number}</Text>
          </View>
        ) : null}
      </View>

      {canManage ? (
        <View style={styles.cardActions}>
          <Pressable style={styles.actionBtn} onPress={() => onEdit(pet)}>
            <Ionicons name="create-outline" size={16} color={theme.textMuted} />
            <Text style={styles.actionText}>Edit</Text>
          </Pressable>
          <Pressable style={[styles.actionBtn, styles.actionDanger]} onPress={() => onRemove(pet)}>
            <Ionicons name="trash-outline" size={16} color={theme.danger} />
            <Text style={[styles.actionText, { color: theme.danger }]}>Remove</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

export function PetsScreen({ principal }: { principal: Principal }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const canManage =
    principal.is_super_admin || principal.permissions.includes("pet.manage");

  const [items, setItems] = useState<Pet[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchText, setSearchText] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [flats, setFlats] = useState<Flat[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Pet | null>(null);
  const fetchingRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadFlats = useCallback(async () => {
    if (!canManage) return;
    try {
      const r = await api.get<Page<Flat>>("/flats", { limit: 100 });
      setFlats(r.items ?? []);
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
        const res = await api.get<Page<Pet>>("/pets", {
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
        setError(e instanceof ApiError ? e.message : "Could not load pets.");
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

  useEffect(() => {
    void loadFlats();
  }, [loadFlats]);

  const reloadAll = useCallback(() => {
    void fetchPage(1, "refresh");
    void loadFlats();
  }, [fetchPage, loadFlats]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || refreshing || page >= pages) return;
    void fetchPage(page + 1, "append");
  }, [fetchPage, loading, loadingMore, refreshing, page, pages]);

  const dueCount = useMemo(() => items.filter((p) => p.vaccination_due).length, [items]);

  const handleRemove = useCallback(
    (pet: Pet) => {
      showConfirm({
        title: "Remove pet?",
        message: `Remove ${pet.name} from Flat ${pet.flat_number ?? ""}?`,
        confirmText: "Remove",
        destructive: true,
        onConfirm: () => {
          void (async () => {
            try {
              await api.delete(`/pets/${pet.id}`);
              reloadAll();
            } catch (e) {
              toastError("Error", e instanceof ApiError ? e.message : "Could not remove pet.");
            }
          })();
        },
      });
    },
    [reloadAll],
  );

  const renderItem = useCallback(
    ({ item }: { item: Pet }) => (
      <PetCard
        pet={item}
        canManage={canManage}
        onEdit={(p) => {
          setEditing(p);
          setModalOpen(true);
        }}
        onRemove={handleRemove}
        theme={theme}
        styles={styles}
      />
    ),
    [canManage, handleRemove, theme, styles],
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerWrap}>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Registered</Text>
            <Text style={styles.statValue}>{total}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Vaccine due</Text>
            <Text style={[styles.statValue, { color: theme.danger }]}>{dueCount}</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, breed, type or flat…"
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

        <View style={styles.metaBar}>
          <Text style={styles.countText}>
            Showing {items.length} of {total} pet{total === 1 ? "" : "s"}
          </Text>
          {canManage ? (
            <Pressable
              style={styles.primaryBtn}
              onPress={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Ionicons name="add" size={16} color={theme.primaryForeground} />
              <Text style={styles.primaryBtnText}>Add pet</Text>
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
    [total, dueCount, searchText, items.length, canManage, error, styles, theme],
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
              <Ionicons name="paw-outline" size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>No pets registered</Text>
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

      {canManage ? (
        <PetFormModal
          visible={modalOpen}
          editing={editing}
          flats={flats}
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

function PetFormModal({
  visible,
  editing,
  flats,
  defaultFlatId,
  onClose,
  onSaved,
  theme,
  styles,
}: {
  visible: boolean;
  editing: Pet | null;
  flats: Flat[];
  defaultFlatId: string;
  onClose: () => void;
  onSaved: () => void;
  theme: ResolvedTheme;
  styles: ReturnType<typeof makeStyles>;
}) {
  const [flatId, setFlatId] = useState("");
  const [name, setName] = useState("");
  const [petType, setPetType] = useState<PetType>("DOG");
  const [breed, setBreed] = useState("");
  const [vaccineExpiry, setVaccineExpiry] = useState("");
  const [monthlyFee, setMonthlyFee] = useState("0");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (editing) {
      setFlatId(editing.flat_id);
      setName(editing.name);
      setPetType((editing.pet_type as PetType) || "DOG");
      setBreed(editing.breed ?? "");
      setVaccineExpiry(editing.vaccination_expiry ?? "");
      setMonthlyFee(String(editing.monthly_fee ?? "0"));
    } else {
      setFlatId(defaultFlatId || flats[0]?.id || "");
      setName("");
      setPetType("DOG");
      setBreed("");
      setVaccineExpiry("");
      setMonthlyFee("0");
    }
    setError(null);
  }, [visible, editing, defaultFlatId, flats]);

  const save = async () => {
    if (!name.trim() || (!editing && !flatId)) {
      setError("Enter a pet name and select a flat.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        pet_type: petType,
        breed: breed.trim() || null,
        vaccination_expiry: vaccineExpiry.trim() || null,
        monthly_fee: monthlyFee.trim() || "0",
      };
      if (editing) {
        await api.patch(`/pets/${editing.id}`, payload);
      } else {
        await api.post("/pets", { ...payload, flat_id: flatId });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save pet.");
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
              {editing ? `Edit ${editing.name}` : "Register pet"}
            </Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 400 }}>
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : undefined}
            {!editing ? (
              <>
                <Text style={styles.inputLabel}>Flat *</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {flats.slice(0, 40).map((f) => (
                    <Pressable
                      key={f.id}
                      style={[styles.chip, flatId === f.id && styles.chipSelected]}
                      onPress={() => setFlatId(f.id)}
                    >
                      <Text style={[styles.chipText, flatId === f.id && styles.chipTextSelected]}>
                        {f.flat_number}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : undefined}
            <Text style={styles.inputLabel}>Name *</Text>
            <TextInput
              style={styles.textInput}
              value={name}
              onChangeText={setName}
              placeholder="Bruno"
              placeholderTextColor={theme.textMuted}
            />
            <Text style={styles.inputLabel}>Type</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {PET_TYPES.map((t) => (
                <Pressable
                  key={t.value}
                  style={[styles.chip, petType === t.value && styles.chipSelected]}
                  onPress={() => setPetType(t.value)}
                >
                  <Text
                    style={[styles.chipText, petType === t.value && styles.chipTextSelected]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.inputLabel}>Breed (optional)</Text>
            <TextInput
              style={styles.textInput}
              value={breed}
              onChangeText={setBreed}
              placeholder="Labrador"
              placeholderTextColor={theme.textMuted}
            />
            <Text style={styles.inputLabel}>Vaccination expiry (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.textInput}
              value={vaccineExpiry}
              onChangeText={setVaccineExpiry}
              placeholder="2027-06-30"
              placeholderTextColor={theme.textMuted}
            />
            <Text style={styles.inputLabel}>Monthly fee (₹)</Text>
            <TextInput
              style={styles.textInput}
              value={monthlyFee}
              onChangeText={setMonthlyFee}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={theme.textMuted}
            />
          </ScrollView>
          <View style={styles.modalFooter}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.submitBtn} disabled={saving} onPress={() => void save()}>
              {saving ? (
                <ActivityIndicator color={theme.primaryForeground} size="small" />
              ) : (
                <Text style={styles.submitBtnText}>{editing ? "Save" : "Add"}</Text>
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
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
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
    title: { fontSize: 15, fontWeight: "700", color: theme.text },
    subText: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeDanger: { backgroundColor: theme.dangerSubtle },
    badgeOk: { backgroundColor: theme.successSubtle },
    badgeText: { fontSize: 11, fontWeight: "700" },
    badgeDangerText: { color: theme.danger },
    badgeOkText: { color: theme.success },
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
      marginBottom: 12,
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
      paddingVertical: 8,
      borderRadius: Math.max(6, theme.radius - 4),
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
