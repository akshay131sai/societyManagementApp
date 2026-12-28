import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import { api, ApiError } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Block, Building, Floor, Principal, StructureSummary } from "../types";
import { showConfirm } from "../services/confirm";

interface StructureScreenProps {
  onOpenFlats: () => void;
  principal?: Principal;
}

export function StructureScreen({ onOpenFlats, principal }: StructureScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const perms = principal?.permissions ?? [];
  const canManageBuildings = !principal || perms.includes("building.manage");
  const canManageBlocks = !principal || perms.includes("block.manage");
  const canManageFloors = !principal || perms.includes("floor.manage");

  const [summary, setSummary] = useState<StructureSummary | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Building modal state
  const [buildingModal, setBuildingModal] = useState<{ open: boolean; editing: Building | null }>({
    open: false,
    editing: null,
  });
  const [bName, setBName] = useState("");
  const [bCode, setBCode] = useState("");
  const [bFloors, setBFloors] = useState("");
  const [bDesc, setBDesc] = useState("");

  // Block modal state
  const [blockModal, setBlockModal] = useState<{
    open: boolean;
    buildingId: string;
    editing: Block | null;
  }>({ open: false, buildingId: "", editing: null });
  const [blkName, setBlkName] = useState("");
  const [blkCode, setBlkCode] = useState("");

  // Floor range modal state
  const [floorModal, setFloorModal] = useState<{ open: boolean; blockId: string; blockName: string }>({
    open: false,
    blockId: "",
    blockName: "",
  });
  const [fromFloor, setFromFloor] = useState("1");
  const [toFloor, setToFloor] = useState("10");

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [s, b, bl, fl] = await Promise.all([
        api.get<StructureSummary>("/structure/summary"),
        api.get<Building[]>("/buildings"),
        api.get<Block[]>("/blocks"),
        api.get<Floor[]>("/floors"),
      ]);
      setSummary(s);
      setBuildings(b);
      setBlocks(bl);
      setFloors(fl);
      setExpanded((prev) => (prev.size === 0 && b.length > 0 ? new Set([b[0].id]) : prev));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load structure.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddBuilding = () => {
    setBName("");
    setBCode("");
    setBFloors("");
    setBDesc("");
    setFormError(null);
    setBuildingModal({ open: true, editing: null });
  };

  const openEditBuilding = (b: Building) => {
    setBName(b.name);
    setBCode(b.code ?? "");
    setBFloors(b.total_floors ? String(b.total_floors) : "");
    setBDesc(b.description ?? "");
    setFormError(null);
    setBuildingModal({ open: true, editing: b });
  };

  const saveBuilding = async () => {
    if (!bName.trim()) {
      setFormError("Enter the building name.");
      return;
    }
    const editing = buildingModal.editing;
    if (!editing && !/^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/.test(bCode.trim())) {
      setFormError("Code must be letters, numbers, or hyphens (e.g. A).");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const body: Record<string, unknown> = {
        name: bName.trim(),
        description: bDesc.trim() || null,
        total_floors: bFloors.trim() ? Number(bFloors) : null,
      };
      if (editing) {
        await api.patch(`/buildings/${editing.id}`, body);
      } else {
        body.code = bCode.trim().toUpperCase();
        await api.post("/buildings", body);
      }
      setBuildingModal({ open: false, editing: null });
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save building.");
    } finally {
      setSaving(false);
    }
  };

  const openAddBlock = (buildingId: string) => {
    setBlkName("");
    setBlkCode("");
    setFormError(null);
    setBlockModal({ open: true, buildingId, editing: null });
  };

  const openEditBlock = (blk: Block) => {
    setBlkName(blk.name);
    setBlkCode(blk.code ?? "");
    setFormError(null);
    setBlockModal({ open: true, buildingId: blk.building_id, editing: blk });
  };

  const saveBlock = async () => {
    if (!blkName.trim()) {
      setFormError("Enter the block name.");
      return;
    }
    const editing = blockModal.editing;
    if (!editing && !blkCode.trim()) {
      setFormError("Enter a short block code.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await api.patch(`/blocks/${editing.id}`, { name: blkName.trim() });
      } else {
        await api.post("/blocks", {
          building_id: blockModal.buildingId,
          name: blkName.trim(),
          code: blkCode.trim().toUpperCase(),
        });
      }
      setBlockModal({ open: false, buildingId: "", editing: null });
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save block.");
    } finally {
      setSaving(false);
    }
  };

  const openAddFloors = (blk: Block) => {
    setFromFloor("1");
    setToFloor("10");
    setFormError(null);
    setFloorModal({ open: true, blockId: blk.id, blockName: blk.name });
  };

  const saveFloors = async () => {
    const f = Number(fromFloor);
    const t = Number(toFloor);
    if (!Number.isFinite(f) || !Number.isFinite(t) || t < f) {
      setFormError("Enter a valid floor range (From ≤ To).");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await api.post("/floors/range", {
        block_id: floorModal.blockId,
        from_number: f,
        to_number: t,
      });
      setFloorModal({ open: false, blockId: "", blockName: "" });
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not add floors.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (kind: "buildings" | "blocks" | "floors", id: string, label: string) => {
    showConfirm({
      title: `Delete ${label}?`,
      message: "This action cannot be undone.",
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/${kind}/${id}`);
            await load(true);
          } catch (e) {
            toastError("Could not delete", e instanceof ApiError ? e.message : "Request failed.");
          }
        })();
      },
    });
  };

  const formatFloorLabel = (fl: Floor) => {
    if (fl.display_name) return fl.display_name;
    if (fl.name) return fl.name;
    if (fl.number === 0) return "Ground Floor";
    if (fl.number < 0) return `Basement ${Math.abs(fl.number)}`;
    return `Floor ${fl.number}`;
  };

  const floorRangeCount =
    Number.isFinite(Number(fromFloor)) &&
    Number.isFinite(Number(toFloor)) &&
    Number(toFloor) >= Number(fromFloor)
      ? Number(toFloor) - Number(fromFloor) + 1
      : 0;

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
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.summaryGrid}>
          {[
            { label: "Buildings", value: summary?.buildings ?? buildings.length, color: theme.primary },
            { label: "Blocks", value: summary?.blocks ?? blocks.length, color: theme.info },
            { label: "Floors", value: summary?.floors ?? floors.length, color: theme.purple },
            { label: "Flats", value: summary?.flats ?? 0, color: theme.success },
          ].map((item) => (
            <View key={item.label} style={styles.summaryCard}>
              <Text style={[styles.summaryValue, { color: item.color }]}>{item.value}</Text>
              <Text style={styles.summaryLabel}>{item.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.ctaRow}>
          <Pressable style={styles.flatsCta} onPress={onOpenFlats}>
            <Ionicons name="home-outline" size={16} color={theme.primary} />
            <Text style={styles.flatsCtaText}>View All Flats</Text>
          </Pressable>
          {canManageBuildings ? (
            <Pressable style={styles.addPrimaryBtn} onPress={openAddBuilding}>
              <Ionicons name="add" size={17} color={theme.primaryForeground} />
              <Text style={styles.addPrimaryBtnText}>Add Building</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.sectionHeading}>Building → Block → Floor Tree</Text>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 28 }} />
        ) : buildings.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="business-outline" size={32} color={theme.textMuted} />
            <Text style={styles.emptyText}>No buildings added yet.</Text>
          </View>
        ) : (
          buildings.map((building) => {
            const isOpen = expanded.has(building.id);
            const bBlocks = blocks.filter((blk) => blk.building_id === building.id);

            return (
              <View key={building.id} style={styles.treeCard}>
                <Pressable style={styles.buildingRow} onPress={() => toggle(building.id)}>
                  <Ionicons
                    name={isOpen ? "chevron-down" : "chevron-forward"}
                    size={18}
                    color={theme.textMuted}
                  />
                  <View style={styles.buildingIcon}>
                    <Ionicons name="business" size={16} color={theme.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.buildingName}>{building.name}</Text>
                    <Text style={styles.meta}>
                      {bBlocks.length} block(s)
                      {building.code ? ` · ${building.code}` : ""}
                      {building.total_floors ? ` · ${building.total_floors} fl` : ""}
                    </Text>
                  </View>
                  {canManageBlocks ? (
                    <Pressable
                      style={styles.iconBtn}
                      onPress={() => openAddBlock(building.id)}
                      accessibilityLabel="Add block"
                    >
                      <Ionicons name="add-circle-outline" size={19} color={theme.info} />
                    </Pressable>
                  ) : null}
                  {canManageBuildings ? (
                    <>
                      <Pressable
                        style={styles.iconBtn}
                        onPress={() => openEditBuilding(building)}
                        accessibilityLabel="Edit building"
                      >
                        <Ionicons name="create-outline" size={18} color={theme.textMuted} />
                      </Pressable>
                      <Pressable
                        style={styles.iconBtn}
                        onPress={() => confirmDelete("buildings", building.id, building.name)}
                        accessibilityLabel="Delete building"
                      >
                        <Ionicons name="trash-outline" size={17} color={theme.danger} />
                      </Pressable>
                    </>
                  ) : null}
                </Pressable>

                {isOpen ? (
                  <View style={styles.childrenWrap}>
                    {bBlocks.length === 0 ? (
                      <Text style={styles.emptyChild}>No blocks in this building.</Text>
                    ) : (
                      bBlocks.map((block) => {
                        const blkOpen = expanded.has(block.id);
                        const blkFloors = floors
                          .filter((fl) => fl.block_id === block.id)
                          .sort((a, b) => a.number - b.number);

                        return (
                          <View key={block.id} style={styles.blockWrap}>
                            <Pressable style={styles.blockRow} onPress={() => toggle(block.id)}>
                              <Ionicons
                                name={blkOpen ? "chevron-down" : "chevron-forward"}
                                size={16}
                                color={theme.textMuted}
                              />
                              <Ionicons name="layers-outline" size={16} color={theme.info} />
                              <View style={{ flex: 1 }}>
                                <Text style={styles.blockName}>{block.name}</Text>
                                <Text style={styles.countTag}>{blkFloors.length} floor(s)</Text>
                              </View>
                              {canManageFloors ? (
                                <Pressable
                                  style={styles.iconBtn}
                                  onPress={() => openAddFloors(block)}
                                  accessibilityLabel="Add floors"
                                >
                                  <Ionicons name="add-outline" size={18} color={theme.purple} />
                                </Pressable>
                              ) : null}
                              {canManageBlocks ? (
                                <>
                                  <Pressable
                                    style={styles.iconBtn}
                                    onPress={() => openEditBlock(block)}
                                    accessibilityLabel="Edit block"
                                  >
                                    <Ionicons name="create-outline" size={16} color={theme.textMuted} />
                                  </Pressable>
                                  <Pressable
                                    style={styles.iconBtn}
                                    onPress={() => confirmDelete("blocks", block.id, block.name)}
                                    accessibilityLabel="Delete block"
                                  >
                                    <Ionicons name="trash-outline" size={15} color={theme.danger} />
                                  </Pressable>
                                </>
                              ) : null}
                            </Pressable>

                            {blkOpen ? (
                              <View style={styles.floorsWrap}>
                                {blkFloors.length === 0 ? (
                                  <Text style={styles.emptyChild}>No floors added.</Text>
                                ) : (
                                  blkFloors.map((floor) => (
                                    <View key={floor.id} style={styles.floorRow}>
                                      <View style={styles.floorDot} />
                                      <Text style={styles.floorName}>{formatFloorLabel(floor)}</Text>
                                      <Text style={styles.floorNum}>#{floor.number}</Text>
                                      {canManageFloors ? (
                                        <Pressable
                                          style={styles.iconBtn}
                                          onPress={() =>
                                            confirmDelete("floors", floor.id, formatFloorLabel(floor))
                                          }
                                        >
                                          <Ionicons name="trash-outline" size={14} color={theme.danger} />
                                        </Pressable>
                                      ) : null}
                                    </View>
                                  ))
                                )}
                              </View>
                            ) : null}
                          </View>
                        );
                      })
                    )}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Building Modal */}
      <Modal
        visible={buildingModal.open}
        transparent
        animationType="slide"
        onRequestClose={() => setBuildingModal({ open: false, editing: null })}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {buildingModal.editing ? "Edit Building" : "Add Building"}
              </Text>
              <Pressable onPress={() => setBuildingModal({ open: false, editing: null })}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}
            <Text style={styles.label}>Name *</Text>
            <TextInput
              style={styles.input}
              value={bName}
              onChangeText={setBName}
              placeholder="Tower A"
              placeholderTextColor={theme.textMuted}
            />
            {!buildingModal.editing ? (
              <>
                <Text style={styles.label}>Code *</Text>
                <TextInput
                  style={styles.input}
                  value={bCode}
                  onChangeText={setBCode}
                  placeholder="A"
                  autoCapitalize="characters"
                  placeholderTextColor={theme.textMuted}
                />
              </>
            ) : null}
            <Text style={styles.label}>Total Floors (optional)</Text>
            <TextInput
              style={styles.input}
              value={bFloors}
              onChangeText={setBFloors}
              keyboardType="number-pad"
              placeholder="12"
              placeholderTextColor={theme.textMuted}
            />
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, { height: 70, textAlignVertical: "top" }]}
              value={bDesc}
              onChangeText={setBDesc}
              multiline
              placeholder="Optional note"
              placeholderTextColor={theme.textMuted}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setBuildingModal({ open: false, editing: null })}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                disabled={saving}
                onPress={() => void saveBuilding()}
              >
                <Text style={styles.saveText}>
                  {saving ? "Saving…" : buildingModal.editing ? "Save Changes" : "Add Building"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Block Modal */}
      <Modal
        visible={blockModal.open}
        transparent
        animationType="slide"
        onRequestClose={() => setBlockModal({ open: false, buildingId: "", editing: null })}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {blockModal.editing ? "Edit Block" : "Add Block"}
              </Text>
              <Pressable onPress={() => setBlockModal({ open: false, buildingId: "", editing: null })}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}
            <Text style={styles.label}>Name *</Text>
            <TextInput
              style={styles.input}
              value={blkName}
              onChangeText={setBlkName}
              placeholder="Wing A"
              placeholderTextColor={theme.textMuted}
            />
            {!blockModal.editing ? (
              <>
                <Text style={styles.label}>Code *</Text>
                <TextInput
                  style={styles.input}
                  value={blkCode}
                  onChangeText={setBlkCode}
                  placeholder="WA"
                  autoCapitalize="characters"
                  placeholderTextColor={theme.textMuted}
                />
              </>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setBlockModal({ open: false, buildingId: "", editing: null })}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                disabled={saving}
                onPress={() => void saveBlock()}
              >
                <Text style={styles.saveText}>
                  {saving ? "Saving…" : blockModal.editing ? "Save Changes" : "Add Block"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Floors Range Modal */}
      <Modal
        visible={floorModal.open}
        transparent
        animationType="slide"
        onRequestClose={() => setFloorModal({ open: false, blockId: "", blockName: "" })}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Floors · {floorModal.blockName}</Text>
              <Pressable onPress={() => setFloorModal({ open: false, blockId: "", blockName: "" })}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}
            <Text style={styles.hint}>
              Creates every floor in the range. Existing floors are left alone.
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>From Floor</Text>
                <TextInput
                  style={styles.input}
                  value={fromFloor}
                  onChangeText={setFromFloor}
                  keyboardType="numbers-and-punctuation"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>To Floor</Text>
                <TextInput
                  style={styles.input}
                  value={toFloor}
                  onChangeText={setToFloor}
                  keyboardType="numbers-and-punctuation"
                />
              </View>
            </View>
            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setFloorModal({ open: false, blockId: "", blockName: "" })}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, (saving || floorRangeCount === 0) && { opacity: 0.6 }]}
                disabled={saving || floorRangeCount === 0}
                onPress={() => void saveFloors()}
              >
                <Text style={styles.saveText}>
                  {saving ? "Adding…" : `Add ${floorRangeCount} Floor(s)`}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 36 },
    errorBanner: {
      backgroundColor: theme.dangerSubtle,
      borderRadius: 8,
      padding: 10,
      marginBottom: 10,
    },
    errorText: { fontSize: 12, color: theme.danger },
    summaryGrid: { flexDirection: "row", gap: 8, marginBottom: 12 },
    summaryCard: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: Math.max(8, theme.radius - 2),
      paddingVertical: 12,
      alignItems: "center",
      borderWidth: 1,
      borderColor: theme.border,
    },
    summaryValue: { fontSize: 18, fontWeight: "700" },
    summaryLabel: { fontSize: 10, color: theme.textMuted, marginTop: 2, fontWeight: "600" },
    ctaRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
    flatsCta: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primarySubtle,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingVertical: 10,
    },
    flatsCtaText: { fontSize: 13, fontWeight: "700", color: theme.primary },
    addPrimaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      backgroundColor: theme.primary,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    addPrimaryBtnText: { fontSize: 13, fontWeight: "700", color: theme.primaryForeground },
    sectionHeading: {
      fontSize: 12,
      fontWeight: "700",
      color: theme.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.6,
      marginBottom: 10,
    },
    treeCard: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      marginBottom: 10,
      overflow: "hidden",
    },
    buildingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      padding: 12,
    },
    buildingIcon: {
      width: 32,
      height: 32,
      borderRadius: Math.max(6, theme.radius - 6),
      backgroundColor: theme.primarySubtle,
      alignItems: "center",
      justifyContent: "center",
    },
    buildingName: { fontSize: 15, fontWeight: "700", color: theme.text },
    meta: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    iconBtn: { padding: 4 },
    childrenWrap: {
      borderTopWidth: 1,
      borderTopColor: theme.border,
      backgroundColor: theme.surfaceAlt,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    blockWrap: {
      marginVertical: 4,
      backgroundColor: theme.surface,
      borderRadius: Math.max(6, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      overflow: "hidden",
    },
    blockRow: { flexDirection: "row", alignItems: "center", gap: 6, padding: 10 },
    blockName: { fontSize: 13, fontWeight: "600", color: theme.text },
    countTag: { fontSize: 11, color: theme.textMuted },
    floorsWrap: {
      borderTopWidth: 1,
      borderTopColor: theme.border,
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: theme.surfaceAlt,
    },
    floorRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 5 },
    floorDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.purple },
    floorName: { flex: 1, fontSize: 13, color: theme.text },
    floorNum: { fontSize: 11, color: theme.textMuted, fontFamily: "monospace" },
    emptyChild: { fontSize: 12, color: theme.textMuted, paddingVertical: 6 },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalCard: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 20,
      paddingBottom: 34,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    modalTitle: { fontSize: 17, fontWeight: "700", color: theme.text },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    hint: { fontSize: 12, color: theme.textMuted, marginBottom: 4 },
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
    formError: {
      fontSize: 12,
      color: theme.danger,
      backgroundColor: theme.dangerSubtle,
      padding: 8,
      borderRadius: 6,
      marginBottom: 6,
    },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 18 },
    cancelBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: Math.max(8, theme.radius - 4),
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: "center",
    },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.primary,
      alignItems: "center",
    },
    saveText: { fontSize: 14, fontWeight: "700", color: theme.primaryForeground },
  });
