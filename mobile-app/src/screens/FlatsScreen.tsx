import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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

import { api, ApiError } from "../services/api";
import { occupancyMetaThemed, useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Block, Building, Flat, FlatBulkResult, Floor, Page, Principal } from "../types";

const FLAT_TYPES_STORAGE_KEY = "nf.mobile.flat_types";
const DEFAULT_FLAT_TYPES = ["1BHK", "2BHK", "3BHK", "4BHK", "PENTHOUSE", "STUDIO"];

interface FlatsScreenProps {
  principal?: Principal;
}

export function FlatsScreen({ principal }: FlatsScreenProps) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const perms = principal?.permissions ?? [];
  const canManage = !principal || perms.includes("flat.manage");

  const [flats, setFlats] = useState<Flat[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [occupancy, setOccupancy] = useState<string>("ALL");
  const [selectedFlat, setSelectedFlat] = useState<Flat | null>(null);

  // Multi-select bulk actions
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Flat types master
  const [flatTypes, setFlatTypes] = useState<string[]>(DEFAULT_FLAT_TYPES);
  const [typesModalOpen, setTypesModalOpen] = useState(false);
  const [newTypeName, setNewTypeName] = useState("");

  // Add/Edit flat modal
  const [editModal, setEditModal] = useState<{ open: boolean; editing: Flat | null }>({
    open: false,
    editing: null,
  });
  const [fFloorId, setFFloorId] = useState("");
  const [fNumber, setFNumber] = useState("");
  const [fType, setFType] = useState("");
  const [fArea, setFArea] = useState("");
  const [fCarpet, setFCarpet] = useState("");
  const [fOccupancy, setFOccupancy] = useState("VACANT");

  // Bulk generate modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bgBuildingId, setBgBuildingId] = useState("");
  const [bgBlockId, setBgBlockId] = useState("");
  const [bgFromFloor, setBgFromFloor] = useState("1");
  const [bgToFloor, setBgToFloor] = useState("5");
  const [bgPerFloor, setBgPerFloor] = useState("4");
  const [bgStartIdx, setBgStartIdx] = useState("1");
  const [bgPattern, setBgPattern] = useState("{building}-{floor}{index:02d}");
  const [bgArea, setBgArea] = useState("1100");
  const [bgType, setBgType] = useState("2BHK");
  const [bgPreview, setBgPreview] = useState<FlatBulkResult | null>(null);

  // Bulk edit modal
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [beType, setBeType] = useState("");
  const [beArea, setBeArea] = useState("");
  const [beOcc, setBeOcc] = useState("");

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    void AsyncStorage.getItem(FLAT_TYPES_STORAGE_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) setFlatTypes(parsed);
      } catch {
        // ignore
      }
    });
  }, []);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const fRes = await api.get<Page<Flat>>("/flats", { page: 1, limit: 100 });
      const rawItems = Array.isArray(fRes) ? fRes : fRes?.items ?? [];
      const fItems =
        !canManage && principal?.flat_ids?.length
          ? rawItems.filter((f) => principal.flat_ids.includes(f.id))
          : rawItems;
      setFlats(fItems);

      if (canManage) {
        const [bRes, blkRes, flRes] = await Promise.all([
          api.get<Building[]>("/buildings").catch(() => []),
          api.get<Block[]>("/blocks").catch(() => []),
          api.get<Floor[]>("/floors").catch(() => []),
        ]);
        setBuildings(bRes);
        setBlocks(blkRes);
        setFloors(flRes);
        setBgBuildingId((cur) => cur || bRes[0]?.id || "");
      } else {
        setBuildings([]);
        setBlocks([]);
        setFloors([]);
      }
    } catch {
      setFlats([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canManage, principal]);

  useEffect(() => {
    void load();
  }, [load]);

  const buildingMap = useMemo(() => new Map(buildings.map((b) => [b.id, b.name])), [buildings]);
  const blockMap = useMemo(() => new Map(blocks.map((b) => [b.id, b.name])), [blocks]);
  const floorMap = useMemo(() => new Map(floors.map((f) => [f.id, f.number])), [floors]);

  const bgBlocks = useMemo(
    () => blocks.filter((b) => b.building_id === bgBuildingId),
    [blocks, bgBuildingId],
  );

  useEffect(() => {
    if (bgBlocks.length > 0 && !bgBlocks.some((b) => b.id === bgBlockId)) {
      setBgBlockId(bgBlocks[0].id);
    }
  }, [bgBlocks, bgBlockId]);

  const filteredFlats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return flats.filter((f) => {
      if (occupancy !== "ALL" && f.occupancy_status !== occupancy) return false;
      if (!q) return true;
      const bName = buildingMap.get(f.building_id) ?? "";
      return (
        f.flat_number.toLowerCase().includes(q) ||
        bName.toLowerCase().includes(q) ||
        (f.flat_type ?? "").toLowerCase().includes(q)
      );
    });
  }, [flats, occupancy, search, buildingMap]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddFlat = () => {
    setFFloorId(floors[0]?.id ?? "");
    setFNumber("");
    setFType(flatTypes[0] ?? "");
    setFArea("");
    setFCarpet("");
    setFOccupancy("VACANT");
    setFormError(null);
    setEditModal({ open: true, editing: null });
  };

  const openEditFlat = (flat: Flat) => {
    setSelectedFlat(null);
    setFFloorId(flat.floor_id);
    setFNumber(flat.flat_number);
    setFType(flat.flat_type ?? "");
    setFArea(String(flat.area_sqft));
    setFCarpet(flat.carpet_area_sqft ? String(flat.carpet_area_sqft) : "");
    setFOccupancy(flat.occupancy_status);
    setFormError(null);
    setEditModal({ open: true, editing: flat });
  };

  const saveFlat = async () => {
    if (!fFloorId || !fNumber.trim() || !fArea.trim()) {
      setFormError("Floor, flat number, and built-up area are required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const body = {
      floor_id: fFloorId,
      flat_number: fNumber.trim(),
      flat_type: fType.trim() || null,
      area_sqft: fArea.trim(),
      carpet_area_sqft: fCarpet.trim() || null,
      occupancy_status: fOccupancy,
    };
    try {
      if (editModal.editing) {
        await api.patch(`/flats/${editModal.editing.id}`, body);
      } else {
        await api.post("/flats", body);
      }
      setEditModal({ open: false, editing: null });
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Could not save flat.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteFlat = (flat: Flat) => {
    Alert.alert(`Delete flat ${flat.flat_number}?`, "This action cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/flats/${flat.id}`);
              setSelectedFlat(null);
              await load(true);
            } catch (e) {
              Alert.alert("Could not delete", e instanceof ApiError ? e.message : "Request failed.");
            }
          })();
        },
      },
    ]);
  };

  const buildBulkBody = (dryRun: boolean) => ({
    block_id: bgBlockId,
    from_floor: Number(bgFromFloor),
    to_floor: Number(bgToFloor),
    flats_per_floor: Number(bgPerFloor),
    pattern: bgPattern.trim(),
    start_index: Number(bgStartIdx),
    area_sqft: bgArea.trim(),
    flat_type: bgType.trim() || null,
    create_missing_floors: true,
    dry_run: dryRun,
  });

  const runBulkGenerate = async (dryRun: boolean) => {
    if (!bgBlockId) {
      setFormError("Select a block.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const res = await api.post<FlatBulkResult>("/flats/bulk", buildBulkBody(dryRun));
      if (dryRun) {
        setBgPreview(res);
      } else {
        setBulkOpen(false);
        setBgPreview(null);
        Alert.alert("Flats created", `Created ${res.created} flat(s), skipped ${res.skipped}.`);
        await load(true);
      }
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Bulk generation failed.");
    } finally {
      setSaving(false);
    }
  };

  const runBulkEdit = async () => {
    const payload: Record<string, unknown> = {};
    if (beType.trim()) payload.flat_type = beType.trim();
    if (beArea.trim()) payload.area_sqft = Number(beArea);
    if (beOcc) payload.occupancy_status = beOcc;
    if (Object.keys(payload).length === 0) {
      setFormError("Enter at least one field to update.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await Promise.all(Array.from(selectedIds).map((id) => api.patch(`/flats/${id}`, payload)));
      setBulkEditOpen(false);
      setSelectMode(false);
      setSelectedIds(new Set());
      setBeType("");
      setBeArea("");
      setBeOcc("");
      await load(true);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Bulk edit failed.");
    } finally {
      setSaving(false);
    }
  };

  const confirmBulkDelete = () => {
    Alert.alert(
      `Delete ${selectedIds.size} selected flat(s)?`,
      "This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await Promise.all(Array.from(selectedIds).map((id) => api.delete(`/flats/${id}`)));
                setSelectMode(false);
                setSelectedIds(new Set());
                await load(true);
              } catch (e) {
                Alert.alert("Delete failed", e instanceof ApiError ? e.message : "Request failed.");
              }
            })();
          },
        },
      ],
    );
  };

  const handleExportCsv = async () => {
    const header = "flat_number,building,block,floor,flat_type,area_sqft,occupancy_status";
    const lines = filteredFlats.map((f) => {
      const b = buildingMap.get(f.building_id) ?? "";
      const blk = (f.block_id && blockMap.get(f.block_id)) ?? "";
      const fl = floorMap.get(f.floor_id) ?? "";
      return [f.flat_number, b, blk, fl, f.flat_type ?? "", f.area_sqft, f.occupancy_status]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",");
    });
    const csv = [header, ...lines].join("\n");
    await Share.share({ message: csv, title: "flats-export.csv" });
  };

  const addFlatType = async () => {
    const name = newTypeName.trim().toUpperCase();
    if (!name || flatTypes.includes(name)) return;
    const next = [...flatTypes, name];
    setFlatTypes(next);
    setNewTypeName("");
    await AsyncStorage.setItem(FLAT_TYPES_STORAGE_KEY, JSON.stringify(next));
  };

  const removeFlatType = async (name: string) => {
    const next = flatTypes.filter((t) => t !== name);
    setFlatTypes(next);
    await AsyncStorage.setItem(FLAT_TYPES_STORAGE_KEY, JSON.stringify(next));
  };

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
        {canManage ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.actionRow}
          >
            <Pressable style={styles.primaryAction} onPress={openAddFlat}>
              <Ionicons name="add" size={16} color={theme.primaryForeground} />
              <Text style={styles.primaryActionText}>Add Flat</Text>
            </Pressable>
            <Pressable
              style={styles.secondaryAction}
              onPress={() => {
                setBgPreview(null);
                setFormError(null);
                setBulkOpen(true);
              }}
            >
              <Ionicons name="sparkles-outline" size={15} color={theme.primary} />
              <Text style={styles.secondaryActionText}>Generate</Text>
            </Pressable>
            <Pressable
              style={[styles.secondaryAction, selectMode && { borderColor: theme.primary }]}
              onPress={() => {
                setSelectMode((v) => !v);
                setSelectedIds(new Set());
              }}
            >
              <Ionicons name="checkbox-outline" size={15} color={theme.primary} />
              <Text style={styles.secondaryActionText}>{selectMode ? "Done" : "Select"}</Text>
            </Pressable>
            <Pressable style={styles.secondaryAction} onPress={() => setTypesModalOpen(true)}>
              <Ionicons name="pricetags-outline" size={15} color={theme.primary} />
              <Text style={styles.secondaryActionText}>Types</Text>
            </Pressable>
            <Pressable style={styles.secondaryAction} onPress={() => void handleExportCsv()}>
              <Ionicons name="download-outline" size={15} color={theme.primary} />
              <Text style={styles.secondaryActionText}>Export CSV</Text>
            </Pressable>
          </ScrollView>
        ) : null}

        {selectMode && selectedIds.size > 0 ? (
          <View style={styles.bulkBar}>
            <Text style={styles.bulkBarText}>{selectedIds.size} selected</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                style={styles.bulkEditBtn}
                onPress={() => {
                  setFormError(null);
                  setBulkEditOpen(true);
                }}
              >
                <Text style={styles.bulkEditText}>Bulk Edit</Text>
              </Pressable>
              <Pressable style={styles.bulkDelBtn} onPress={confirmBulkDelete}>
                <Text style={styles.bulkDelText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {!canManage ? (
          <View style={styles.flatAdminBanner}>
            <Ionicons name="shield-checkmark" size={18} color={theme.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.flatAdminTitle}>
                {principal?.roles?.includes("FLAT_OWNER") ||
                principal?.roles?.includes("FLAT_CO_ADMIN")
                  ? "Flat Admin"
                  : "Resident"}{" "}
                ·{" "}
                {flats.length > 0
                  ? `Flat ${flats.map((f) => f.flat_number).join(", ")}`
                  : principal?.flat_numbers?.length
                    ? `Flat ${principal.flat_numbers.join(", ")}`
                    : "Your Flat"}
              </Text>
              <Text style={styles.flatAdminSub}>
                Showing only your assigned flat details.
              </Text>
            </View>
          </View>
        ) : null}

        {(canManage || flats.length > 1) ? (
          <>
            <View style={styles.searchRow}>
              <Ionicons name="search-outline" size={16} color={theme.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search flat number, building, type…"
                placeholderTextColor={theme.textMuted}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {[
                { key: "ALL", label: `All (${flats.length})` },
                { key: "OWNER_OCCUPIED", label: "Owner Occupied" },
                { key: "RENTED", label: "Rented" },
                { key: "VACANT", label: "Vacant" },
              ].map((item) => {
                const active = occupancy === item.key;
                return (
                  <Pressable
                    key={item.key}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setOccupancy(item.key)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
        ) : filteredFlats.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="home-outline" size={32} color={theme.textMuted} />
            <Text style={styles.emptyText}>No flats found.</Text>
          </View>
        ) : (
          filteredFlats.map((flat) => {
            const occ = occupancyMetaThemed(flat.occupancy_status, theme);
            const bName = flat.building_name ?? buildingMap.get(flat.building_id) ?? "—";
            const blkName =
              flat.block_name ?? (flat.block_id ? blockMap.get(flat.block_id) : null);
            const floorNum = flat.floor_number ?? floorMap.get(flat.floor_id);
            const isChecked = selectedIds.has(flat.id);

            return (
              <Pressable
                key={flat.id}
                style={[styles.card, isChecked && { borderColor: theme.primary }]}
                onPress={() => (selectMode ? toggleSelect(flat.id) : setSelectedFlat(flat))}
              >
                <View style={styles.cardTop}>
                  {selectMode ? (
                    <Ionicons
                      name={isChecked ? "checkbox" : "square-outline"}
                      size={22}
                      color={isChecked ? theme.primary : theme.textMuted}
                    />
                  ) : (
                    <View style={styles.flatIcon}>
                      <Ionicons name="home" size={18} color={theme.primary} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.flatNumber}>{flat.flat_number}</Text>
                    <Text style={styles.flatMeta}>
                      {bName}
                      {blkName ? ` · ${blkName}` : ""}
                      {floorNum !== undefined ? ` · Floor ${floorNum}` : ""}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: occ.bg }]}>
                    <Text style={[styles.badgeText, { color: occ.color }]}>{occ.label}</Text>
                  </View>
                </View>

                <View style={styles.detailStrip}>
                  <Text style={styles.detailText}>
                    Type: <Text style={styles.detailBold}>{flat.flat_type || "—"}</Text>
                  </Text>
                  <Text style={styles.detailText}>
                    Area: <Text style={styles.detailBold}>{flat.area_sqft} sqft</Text>
                  </Text>
                </View>
                {!canManage ? (
                  <View style={{ marginTop: 10, gap: 4 }}>
                    <DetailRow label="Building" value={bName} styles={styles} />
                    <DetailRow label="Block" value={blkName || "—"} styles={styles} />
                    <DetailRow
                      label="Floor"
                      value={floorNum !== undefined ? `Floor ${floorNum}` : "—"}
                      styles={styles}
                    />
                    <DetailRow
                      label="Carpet Area"
                      value={flat.carpet_area_sqft ? `${flat.carpet_area_sqft} sqft` : "—"}
                      styles={styles}
                    />
                    <DetailRow
                      label="Base Maintenance"
                      value={
                        flat.base_maintenance_override != null
                          ? `₹${flat.base_maintenance_override}`
                          : "Default"
                      }
                      styles={styles}
                    />
                  </View>
                ) : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Detail Modal */}
      <Modal
        visible={selectedFlat !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedFlat(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Flat {selectedFlat?.flat_number}</Text>
              <Pressable onPress={() => setSelectedFlat(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>

            {selectedFlat ? (
              <View style={{ gap: 6 }}>
                <DetailRow
                  label="Building"
                  value={selectedFlat.building_name ?? buildingMap.get(selectedFlat.building_id) ?? "—"}
                  styles={styles}
                />
                <DetailRow
                  label="Block"
                  value={
                    selectedFlat.block_name ??
                    ((selectedFlat.block_id && blockMap.get(selectedFlat.block_id)) || "—")
                  }
                  styles={styles}
                />
                <DetailRow
                  label="Floor"
                  value={
                    (selectedFlat.floor_number ?? floorMap.get(selectedFlat.floor_id)) !== undefined
                      ? String(selectedFlat.floor_number ?? floorMap.get(selectedFlat.floor_id))
                      : "—"
                  }
                  styles={styles}
                />
                <DetailRow label="Type" value={selectedFlat.flat_type || "—"} styles={styles} />
                <DetailRow label="Built-up Area" value={`${selectedFlat.area_sqft} sqft`} styles={styles} />
                <DetailRow label="Carpet Area" value={selectedFlat.carpet_area_sqft ? `${selectedFlat.carpet_area_sqft} sqft` : "—"} styles={styles} />
                <DetailRow label="Occupancy" value={occupancyMetaThemed(selectedFlat.occupancy_status, theme).label} styles={styles} />
                <DetailRow
                  label="Base Maintenance"
                  value={selectedFlat.base_maintenance_override != null ? `₹${selectedFlat.base_maintenance_override}` : "Default"}
                  styles={styles}
                />

                {canManage ? (
                  <View style={styles.modalActions}>
                    <Pressable style={styles.dangerBtn} onPress={() => confirmDeleteFlat(selectedFlat)}>
                      <Ionicons name="trash-outline" size={16} color={theme.danger} />
                      <Text style={styles.dangerBtnText}>Delete</Text>
                    </Pressable>
                    <Pressable style={styles.saveBtn} onPress={() => openEditFlat(selectedFlat)}>
                      <Text style={styles.saveText}>Edit Flat</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Add/Edit Flat Modal */}
      <Modal
        visible={editModal.open}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModal({ open: false, editing: null })}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editModal.editing ? `Edit ${editModal.editing.flat_number}` : "Add Flat"}
              </Text>
              <Pressable onPress={() => setEditModal({ open: false, editing: null })}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}

            <Text style={styles.label}>Floor *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {floors.map((fl) => {
                const blk = blockMap.get(fl.block_id) ?? "";
                const active = fFloorId === fl.id;
                return (
                  <Pressable
                    key={fl.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setFFloorId(fl.id)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {blk ? `${blk} ` : ""}F{fl.number}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.label}>Flat Number *</Text>
            <TextInput style={styles.input} value={fNumber} onChangeText={setFNumber} placeholder="A-101" placeholderTextColor={theme.textMuted} />

            <Text style={styles.label}>Flat Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {flatTypes.map((t) => (
                <Pressable
                  key={t}
                  style={[styles.chip, fType === t && styles.chipActive]}
                  onPress={() => setFType(fType === t ? "" : t)}
                >
                  <Text style={[styles.chipText, fType === t && styles.chipTextActive]}>{t}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Built-up sqft *</Text>
                <TextInput style={styles.input} value={fArea} onChangeText={setFArea} keyboardType="decimal-pad" placeholder="1100" placeholderTextColor={theme.textMuted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Carpet sqft</Text>
                <TextInput style={styles.input} value={fCarpet} onChangeText={setFCarpet} keyboardType="decimal-pad" placeholder="850" placeholderTextColor={theme.textMuted} />
              </View>
            </View>

            <Text style={styles.label}>Occupancy</Text>
            <View style={styles.wrapRow}>
              {["VACANT", "OWNER_OCCUPIED", "RENTED"].map((status) => (
                <Pressable
                  key={status}
                  style={[styles.chip, fOccupancy === status && styles.chipActive]}
                  onPress={() => setFOccupancy(status)}
                >
                  <Text style={[styles.chipText, fOccupancy === status && styles.chipTextActive]}>
                    {occupancyMetaThemed(status, theme).label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setEditModal({ open: false, editing: null })}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void saveFlat()}>
                <Text style={styles.saveText}>{saving ? "Saving…" : editModal.editing ? "Save" : "Add Flat"}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Bulk Generate Modal */}
      <Modal visible={bulkOpen} transparent animationType="slide" onRequestClose={() => setBulkOpen(false)}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Generate Flats</Text>
              <Pressable onPress={() => setBulkOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}

            <Text style={styles.label}>Building</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {buildings.map((b) => (
                <Pressable key={b.id} style={[styles.chip, bgBuildingId === b.id && styles.chipActive]} onPress={() => setBgBuildingId(b.id)}>
                  <Text style={[styles.chipText, bgBuildingId === b.id && styles.chipTextActive]}>{b.name}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={styles.label}>Block</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {bgBlocks.map((b) => (
                <Pressable key={b.id} style={[styles.chip, bgBlockId === b.id && styles.chipActive]} onPress={() => setBgBlockId(b.id)}>
                  <Text style={[styles.chipText, bgBlockId === b.id && styles.chipTextActive]}>{b.name}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>From Floor</Text>
                <TextInput style={styles.input} value={bgFromFloor} onChangeText={setBgFromFloor} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>To Floor</Text>
                <TextInput style={styles.input} value={bgToFloor} onChangeText={setBgToFloor} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Per Floor</Text>
                <TextInput style={styles.input} value={bgPerFloor} onChangeText={setBgPerFloor} keyboardType="number-pad" />
              </View>
            </View>

            <Text style={styles.label}>Pattern</Text>
            <TextInput style={styles.input} value={bgPattern} onChangeText={setBgPattern} />

            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Start Index</Text>
                <TextInput style={styles.input} value={bgStartIdx} onChangeText={setBgStartIdx} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Area (sqft)</Text>
                <TextInput style={styles.input} value={bgArea} onChangeText={setBgArea} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Type</Text>
                <TextInput style={styles.input} value={bgType} onChangeText={setBgType} />
              </View>
            </View>

            {bgPreview ? (
              <View style={styles.previewBox}>
                <Text style={styles.previewTitle}>
                  Preview: {bgPreview.created} to create · {bgPreview.skipped} conflicts
                </Text>
                <Text style={styles.previewText} numberOfLines={4}>
                  {bgPreview.preview.slice(0, 20).join(", ")}
                  {bgPreview.preview.length > 20 ? "…" : ""}
                </Text>
              </View>
            ) : null}

            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} disabled={saving} onPress={() => void runBulkGenerate(true)}>
                <Text style={styles.cancelText}>Preview</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void runBulkGenerate(false)}>
                <Text style={styles.saveText}>{saving ? "Creating…" : "Create Flats"}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Bulk Edit Modal */}
      <Modal visible={bulkEditOpen} transparent animationType="slide" onRequestClose={() => setBulkEditOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Bulk Edit ({selectedIds.size} flats)</Text>
              <Pressable onPress={() => setBulkEditOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}
            <Text style={styles.label}>Flat Type (optional)</Text>
            <TextInput style={styles.input} value={beType} onChangeText={setBeType} placeholder="Leave blank to keep" placeholderTextColor={theme.textMuted} />
            <Text style={styles.label}>Area sqft (optional)</Text>
            <TextInput style={styles.input} value={beArea} onChangeText={setBeArea} keyboardType="decimal-pad" placeholder="Leave blank to keep" placeholderTextColor={theme.textMuted} />
            <Text style={styles.label}>Occupancy (optional)</Text>
            <View style={styles.wrapRow}>
              {["", "VACANT", "OWNER_OCCUPIED", "RENTED"].map((status) => (
                <Pressable key={status || "keep"} style={[styles.chip, beOcc === status && styles.chipActive]} onPress={() => setBeOcc(status)}>
                  <Text style={[styles.chipText, beOcc === status && styles.chipTextActive]}>
                    {status ? occupancyMetaThemed(status, theme).label : "Unchanged"}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setBulkEditOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void runBulkEdit()}>
                <Text style={styles.saveText}>{saving ? "Applying…" : "Apply"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Flat Types Master Modal */}
      <Modal visible={typesModalOpen} transparent animationType="slide" onRequestClose={() => setTypesModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Flat Types Master</Text>
              <Pressable onPress={() => setTypesModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={newTypeName}
                onChangeText={setNewTypeName}
                placeholder="e.g. DUPLEX"
                autoCapitalize="characters"
                placeholderTextColor={theme.textMuted}
              />
              <Pressable style={styles.addTypeBtn} onPress={() => void addFlatType()}>
                <Text style={styles.saveText}>Add</Text>
              </Pressable>
            </View>
            <View style={styles.wrapRow}>
              {flatTypes.map((t) => (
                <Pressable key={t} style={styles.typePill} onPress={() => void removeFlatType(t)}>
                  <Text style={styles.typePillText}>{t}</Text>
                  <Ionicons name="close-circle" size={15} color={theme.textMuted} />
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function DetailRow({ label, value, styles }: { label: string; value: string; styles: ReturnType<typeof makeStyles> }) {
  return (
    <View style={styles.modalRow}>
      <Text style={styles.modalLabel}>{label}</Text>
      <Text style={styles.modalValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    actionRow: { gap: 8, paddingBottom: 12 },
    flatAdminBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: theme.primarySubtle,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.primary,
      padding: 12,
      marginBottom: 12,
    },
    flatAdminTitle: { fontSize: 14, fontWeight: "700", color: theme.primary },
    flatAdminSub: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    primaryAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: theme.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    },
    primaryActionText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    secondaryAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
    },
    secondaryActionText: { fontSize: 12, fontWeight: "600", color: theme.primary },
    bulkBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: theme.primarySubtle,
      padding: 10,
      borderRadius: 10,
      marginBottom: 10,
    },
    bulkBarText: { fontSize: 13, fontWeight: "700", color: theme.primary },
    bulkEditBtn: { backgroundColor: theme.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
    bulkEditText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    bulkDelBtn: { backgroundColor: theme.dangerSubtle, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
    bulkDelText: { fontSize: 12, fontWeight: "700", color: theme.danger },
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
    wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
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
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      padding: 14,
      borderWidth: 1,
      borderColor: theme.border,
      marginBottom: 10,
    },
    cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
    flatIcon: {
      width: 38,
      height: 38,
      borderRadius: Math.max(6, theme.radius - 4),
      backgroundColor: theme.primarySubtle,
      alignItems: "center",
      justifyContent: "center",
    },
    flatNumber: { fontSize: 15, fontWeight: "700", color: theme.text },
    flatMeta: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 10, fontWeight: "700" },
    detailStrip: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    detailText: { fontSize: 12, color: theme.textMuted },
    detailBold: { color: theme.text, fontWeight: "600" },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalScroll: { maxHeight: "88%" },
    modalCard: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 20,
      paddingBottom: 34,
    },
    modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text },
    modalRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    modalLabel: { fontSize: 13, color: theme.textMuted },
    modalValue: { fontSize: 13, fontWeight: "600", color: theme.text },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    input: {
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingHorizontal: 12,
      paddingVertical: 9,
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
    previewBox: {
      marginTop: 12,
      backgroundColor: theme.primarySubtle,
      borderRadius: 8,
      padding: 10,
    },
    previewTitle: { fontSize: 12, fontWeight: "700", color: theme.primary, marginBottom: 4 },
    previewText: { fontSize: 12, color: theme.text },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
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
    dangerBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: Math.max(8, theme.radius - 4),
      backgroundColor: theme.dangerSubtle,
    },
    dangerBtnText: { fontSize: 14, fontWeight: "700", color: theme.danger },
    addTypeBtn: {
      backgroundColor: theme.primary,
      paddingHorizontal: 18,
      borderRadius: Math.max(8, theme.radius - 4),
      justifyContent: "center",
    },
    typePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: theme.surfaceAlt,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    typePillText: { fontSize: 12, fontWeight: "600", color: theme.text },
  });
