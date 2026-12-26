import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Block, Building, Floor, StructureSummary } from "../types";

export function StructureScreen({ onOpenFlats }: { onOpenFlats: () => void }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [summary, setSummary] = useState<StructureSummary | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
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
    },
    [expanded.size],
  );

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
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void load(true)}
          colors={[theme.primary]}
          tintColor={theme.primary}
        />
      }
    >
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

      <Pressable style={styles.flatsCta} onPress={onOpenFlats}>
        <Ionicons name="home-outline" size={16} color={theme.primary} />
        <Text style={styles.flatsCtaText}>View All Flats</Text>
        <Ionicons name="chevron-forward" size={16} color={theme.primary} />
      </Pressable>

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
                          <Pressable style={styles.blockRow} onPress={() => toggle(block.id)}>
                            <Ionicons
                              name={blkOpen ? "chevron-down" : "chevron-forward"}
                              size={16}
                              color={theme.textMuted}
                            />
                            <Ionicons name="layers-outline" size={16} color={theme.info} />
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
                                    <Text style={styles.floorName}>{formatFloorLabel(floor)}</Text>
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

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    summaryGrid: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 12,
    },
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
    flatsCta: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primarySubtle,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingVertical: 10,
      marginBottom: 16,
    },
    flatsCtaText: { fontSize: 13, fontWeight: "700", color: theme.primary },
    sectionHeading: {
      fontSize: 13,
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
      gap: 10,
      padding: 14,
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
    childrenWrap: {
      borderTopWidth: 1,
      borderTopColor: theme.border,
      backgroundColor: theme.surfaceAlt,
      paddingHorizontal: 14,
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
    blockRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      padding: 10,
    },
    blockName: { flex: 1, fontSize: 13, fontWeight: "600", color: theme.text },
    countTag: { fontSize: 11, color: theme.textMuted },
    floorsWrap: {
      borderTopWidth: 1,
      borderTopColor: theme.border,
      paddingHorizontal: 14,
      paddingVertical: 6,
      backgroundColor: theme.surfaceAlt,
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
      backgroundColor: theme.purple,
    },
    floorName: { flex: 1, fontSize: 13, color: theme.text },
    floorNum: { fontSize: 11, color: theme.textMuted, fontFamily: "monospace" },
    emptyChild: { fontSize: 12, color: theme.textMuted, paddingVertical: 6 },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
  });
