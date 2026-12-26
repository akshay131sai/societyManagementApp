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

import { api } from "../services/api";
import { occupancyMetaThemed, useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Block, Building, Flat, Floor, Page } from "../types";

export function FlatsScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [occupancy, setOccupancy] = useState<string>("ALL");
  const [selectedFlat, setSelectedFlat] = useState<Flat | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [fRes, bRes, blkRes, flRes] = await Promise.all([
        api.get<Page<Flat>>("/flats", { page: 1, limit: 200 }),
        api.get<Building[]>("/buildings"),
        api.get<Block[]>("/blocks"),
        api.get<Floor[]>("/floors"),
      ]);
      setFlats(Array.isArray(fRes) ? fRes : fRes?.items ?? []);
      setBuildings(bRes);
      setBlocks(blkRes);
      setFloors(flRes);
    } catch {
      setFlats([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const buildingMap = useMemo(
    () => new Map(buildings.map((b) => [b.id, b.name])),
    [buildings],
  );
  const blockMap = useMemo(
    () => new Map(blocks.map((b) => [b.id, b.name])),
    [blocks],
  );
  const floorMap = useMemo(
    () => new Map(floors.map((f) => [f.id, f.number])),
    [floors],
  );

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
            const bName = buildingMap.get(flat.building_id) ?? "—";
            const blkName = flat.block_id ? blockMap.get(flat.block_id) : null;
            const floorNum = floorMap.get(flat.floor_id);

            return (
              <Pressable
                key={flat.id}
                style={styles.card}
                onPress={() => setSelectedFlat(flat)}
              >
                <View style={styles.cardTop}>
                  <View style={styles.flatIcon}>
                    <Ionicons name="home" size={18} color={theme.primary} />
                  </View>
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
              </Pressable>
            );
          })
        )}
      </ScrollView>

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
              <View style={{ gap: 10 }}>
                <DetailRow
                  label="Building"
                  value={buildingMap.get(selectedFlat.building_id) ?? "—"}
                  styles={styles}
                />
                <DetailRow
                  label="Block"
                  value={(selectedFlat.block_id && blockMap.get(selectedFlat.block_id)) || "—"}
                  styles={styles}
                />
                <DetailRow
                  label="Floor"
                  value={
                    floorMap.get(selectedFlat.floor_id) !== undefined
                      ? String(floorMap.get(selectedFlat.floor_id))
                      : "—"
                  }
                  styles={styles}
                />
                <DetailRow label="Type" value={selectedFlat.flat_type || "—"} styles={styles} />
                <DetailRow
                  label="Built-up Area"
                  value={`${selectedFlat.area_sqft} sqft`}
                  styles={styles}
                />
                <DetailRow
                  label="Carpet Area"
                  value={
                    selectedFlat.carpet_area_sqft ? `${selectedFlat.carpet_area_sqft} sqft` : "—"
                  }
                  styles={styles}
                />
                <DetailRow
                  label="Occupancy"
                  value={occupancyMetaThemed(selectedFlat.occupancy_status, theme).label}
                  styles={styles}
                />
                <DetailRow
                  label="Base Maintenance"
                  value={
                    selectedFlat.base_maintenance_override !== null &&
                    selectedFlat.base_maintenance_override !== undefined
                      ? `₹${selectedFlat.base_maintenance_override}`
                      : "Default"
                  }
                  styles={styles}
                />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function DetailRow({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof makeStyles>;
}) {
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
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.surface,
    },
    chipActive: {
      borderColor: theme.primary,
      backgroundColor: theme.primarySubtle,
    },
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
    modalBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "flex-end",
    },
    modalCard: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 20,
      paddingBottom: 36,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16,
    },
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
  });
