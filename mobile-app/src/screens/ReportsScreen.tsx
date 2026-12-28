import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { toastError } from "../services/toast";
import { ApiError, api } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";

interface ReportMeta {
  key: string;
  title: string;
  description: string;
  permission?: string;
}

interface ReportResult {
  title?: string;
  columns?: string[];
  rows?: Record<string, unknown>[];
  summary?: Record<string, unknown>;
}

export function ReportsScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [reports, setReports] = useState<ReportMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [active, setActive] = useState<ReportMeta | null>(null);
  const [result, setResult] = useState<ReportResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await api.get<ReportMeta[]>("/reports");
      setReports(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load reports.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runReport = async (rep: ReportMeta) => {
    setActive(rep);
    setResult(null);
    setRunning(true);
    try {
      const data = await api.get<ReportResult>(`/reports/${rep.key}`);
      setResult(data);
    } catch (e) {
      toastError("Could not load report", e instanceof ApiError ? e.message : "Error");
      setActive(null);
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <FlatList
        data={reports}
        keyExtractor={(item) => item.key}
        contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            colors={[theme.primary]}
            tintColor={theme.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="bar-chart-outline" size={32} color={theme.textMuted} />
            <Text style={styles.emptyTitle}>{error ?? "No reports available"}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => void runReport(item)}>
            <View style={styles.row}>
              <View style={styles.iconBadge}>
                <Ionicons name="bar-chart-outline" size={20} color={theme.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.desc}>{item.description}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </View>
          </Pressable>
        )}
      />

      <Modal
        visible={active !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActive(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{active?.title}</Text>
              <Pressable onPress={() => setActive(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {running ? (
              <ActivityIndicator style={{ padding: 32 }} color={theme.primary} />
            ) : (
              <ScrollView style={{ maxHeight: 440 }}>
                {result?.summary ? (
                  <View style={styles.summaryBox}>
                    {Object.entries(result.summary).map(([k, v]) => (
                      <View key={k} style={styles.kvRow}>
                        <Text style={styles.kvKey}>{k.replaceAll("_", " ")}</Text>
                        <Text style={styles.kvVal}>{String(v ?? "—")}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {(result?.rows ?? []).slice(0, 50).map((r, idx) => (
                  <View key={idx} style={styles.dataRow}>
                    {Object.entries(r).map(([k, v]) => (
                      <View key={k} style={styles.kvRow}>
                        <Text style={styles.kvKey}>{k.replaceAll("_", " ")}</Text>
                        <Text style={styles.kvVal}>{String(v ?? "—")}</Text>
                      </View>
                    ))}
                  </View>
                ))}
                {(result?.rows ?? []).length === 0 ? (
                  <Text style={[styles.desc, { textAlign: "center", padding: 20 }]}>
                    No records for this report.
                  </Text>
                ) : null}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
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
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    row: { flexDirection: "row", alignItems: "center", gap: 12 },
    iconBadge: {
      width: 42,
      height: 42,
      borderRadius: Math.max(8, theme.radius - 2),
      backgroundColor: theme.primarySubtle,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { fontSize: 15, fontWeight: "700", color: theme.text },
    desc: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
    emptyBox: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: theme.border,
      padding: 32,
      alignItems: "center",
      gap: 6,
    },
    emptyTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
    modalBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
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
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    modalTitle: { fontSize: 18, fontWeight: "700", color: theme.text, flex: 1 },
    summaryBox: {
      backgroundColor: theme.primarySubtle,
      borderRadius: Math.max(8, theme.radius - 2),
      padding: 12,
      marginBottom: 10,
    },
    dataRow: {
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: Math.max(8, theme.radius - 2),
      padding: 10,
      marginBottom: 8,
      backgroundColor: theme.surfaceAlt,
    },
    kvRow: { flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 2 },
    kvKey: { fontSize: 11, color: theme.textMuted, textTransform: "capitalize" },
    kvVal: { fontSize: 12, fontWeight: "600", color: theme.text },
  });
