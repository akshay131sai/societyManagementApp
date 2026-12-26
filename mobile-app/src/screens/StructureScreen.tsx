import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { api } from "../services/api";
import { COLORS } from "../theme";
import type { Block, Building, Floor, StructureSummary } from "../types";

export function StructureScreen({ onOpenFlats }: { onOpenFlats: () => void }) {
  const [summary, setSummary] = useState<StructureSummary | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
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
      if (b.length > 0 && expanded.size === 0) {
        setExpanded(new Set([b[0].id]));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [expanded.size]);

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

  const formatFloorLabel = (fl: Floor) => {
    if (fl.display_name) return fl.display_name;
    if (fl.name) return fl.name;
    if (fl.number === 0) return "Ground Floor";
    if (fl.number < 0) return `Basement ${Math.abs(fl.number)}`;
    return `Floor ${fl.number}`;
  };

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />
      }
    >
      <View style={styles.summaryGrid}>
        {[
          { label: "Buildings", value: summary?.buildings ?? buildings.length, color: COLORS.primary },
          { label: "Blocks", value: summary?.blocks ?? blocks.length, color: COLORS.info },
          { label: "Floors", value: summary?.floors ?? floors.length, color: COLORS.purple },
          { label: "Flats", value: summary?.flats ?? 0, color: COLORS.success },
        ].map((item) => (
          <View key={item.label} style={styles.summaryCard}>
            <Text style={[styles.summaryValue, { color: item.color }]}>{item.value}</Text>
            <Text style={styles.summaryLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      <Pressable style={styles.flatsCta} onPress={onOpenFlats}>
        <Ionicons name="home-outline" size={16} color={COLORS.primary} />
        <Text style={styles.flatsCtaText}>View All Flats</Text>
        <Ionicons name="chevron-forward" size={16} color={COLORS.primary} />
      </Pressable>

      <Text style={styles.sectionHeading}>Building → Block → Floor Tree</Text>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 28 }} />
      ) : buildings.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="business-outline" size={32} color={COLORS.textMuted} />
          <Text style={styles.emptyText}>No buildings added yet.</Text>
        </View>
      ) : (
        buildings.map((building) => {
          const isOpen = expanded.has(building.id);
          const bBlocks = blocks.filter((blk) => blk.building_id === building.id);

          return (
            <View key={building.id} style={styles.treeCard}>
              <Pressable
                style={styles.buildingRow}
                onPress={() => toggle(building.id)}
              >
                <Ionicons
                  name={isOpen ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={COLORS.textMuted}
                />
                <View style={styles.buildingIcon}>
                  <Ionicons name="business" size={16} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.buildingName}>{building.name}</Text>
                  <Text style={styles.meta}>
                    {bBlocks.length} block(s)
                    {building.code ? ` · ${building.code}` : ""}
                  </Text>
                </View>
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
                          <Pressable
                            style={styles.blockRow}
                            onPress={() => toggle(block.id)}
                          >
                            <Ionicons
                              name={blkOpen ? "chevron-down" : "chevron-forward"}
                              size={16}
                              color={COLORS.textMuted}
                            />
                            <Ionicons name="layers-outline" size={16} color={COLORS.info} />
                            <Text style={styles.blockName}>{block.name}</Text>
                            <Text style={styles.countTag}>{blkFloors.length} floor(s)</Text>
                          </Pressable>

                          {blkOpen ? (
                            <View style={styles.floorsWrap}>
                              {blkFloors.length === 0 ? (
                                <Text style={styles.emptyChild}>No floors added.</Text>
                              ) : (
                                blkFloors.map((floor) => (
                                  <View key={floor.id} style={styles.floorRow}>
                                    <View style={styles.floorDot} />
                                    <Text style={styles.floorName}>
                                      {formatFloorLabel(floor)}
                                    </Text>
                                    <Text style={styles.floorNum}>#{floor.number}</Text>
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
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32 },
  summaryGrid: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryValue: { fontSize: 18, fontWeight: "700" },
  summaryLabel: { fontSize: 10, color: COLORS.textMuted, marginTop: 2, fontWeight: "600" },
  flatsCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: COLORS.primarySubtle,
    borderRadius: 10,
    paddingVertical: 10,
    marginBottom: 16,
  },
  flatsCtaText: { fontSize: 13, fontWeight: "700", color: COLORS.primary },
  sectionHeading: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  treeCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    overflow: "hidden",
  },
  buildingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
  },
  buildingIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.primarySubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  buildingName: { fontSize: 15, fontWeight: "700", color: COLORS.text },
  meta: { fontSize: 11, color: COLORS.textMuted, marginTop: 1 },
  childrenWrap: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  blockWrap: {
    marginVertical: 4,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
  },
  blockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
  },
  blockName: { flex: 1, fontSize: 13, fontWeight: "600", color: COLORS.text },
  countTag: { fontSize: 11, color: COLORS.textMuted },
  floorsWrap: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: COLORS.surfaceAlt,
  },
  floorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  floorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.purple,
  },
  floorName: { flex: 1, fontSize: 13, color: COLORS.text },
  floorNum: { fontSize: 11, color: COLORS.textMuted, fontFamily: "monospace" },
  emptyChild: { fontSize: 12, color: COLORS.textMuted, paddingVertical: 6 },
  empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
  emptyText: { fontSize: 13, color: COLORS.textMuted },
});
