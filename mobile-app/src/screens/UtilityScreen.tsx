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

import { toastSuccess } from "../services/toast";
import { api, ApiError } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type {
  ConsumptionTrend,
  Flat,
  Page,
  PendingFlat,
  Principal,
  SocietyConsumptionPoint,
  UtilityKind,
  UtilityReading,
} from "../types";

function toNum(v: string | number | null | undefined): number {
  if (v == null) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function fmtNum(v: string | number | null | undefined): string {
  if (v == null) return "—";
  return toNum(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function UtilityScreen({
  utility,
  principal,
}: {
  utility: UtilityKind;
  principal: Principal;
}) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const isElectricity = utility === "electricity";
  const unit = isElectricity ? "kWh" : "kL";
  const managePerm = isElectricity ? "electricity.manage" : "water.manage";
  const canManage = principal.permissions.includes(managePerm);

  const [flats, setFlats] = useState<Flat[]>([]);
  // Residents/flat admins are strictly locked to their own flat(s) — never "All Flats".
  const [flatId, setFlatId] = useState<string>(principal.flat_ids?.[0] ?? "");
  const [readings, setReadings] = useState<UtilityReading[]>([]);
  const [trend, setTrend] = useState<ConsumptionTrend | null>(null);
  const [societyTrend, setSocietyTrend] = useState<SocietyConsumptionPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Bulk entry modal (managers only)
  const [entryOpen, setEntryOpen] = useState(false);
  const [pending, setPending] = useState<PendingFlat[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [readingDate, setReadingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [entryLoading, setEntryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  useEffect(() => {
    if (!principal.permissions.includes("flat.read")) return;
    api
      .get<Page<Flat>>("/flats", { limit: 100 })
      .then((res) => {
        const items = Array.isArray(res) ? res : res?.items ?? [];
        const allowed = canManage
          ? items
          : items.filter((f) => principal.flat_ids.includes(f.id));
        const usable = allowed.length > 0 ? allowed : items;
        setFlats(usable);
        setFlatId((cur) => {
          if (cur && usable.some((f) => f.id === cur)) return cur;
          return usable[0]?.id || principal.flat_ids?.[0] || "";
        });
      })
      .catch(() => undefined);
  }, [principal.permissions, principal.flat_ids, canManage]);

  const effectiveFlatId = canManage
    ? flatId
    : flatId || principal.flat_ids?.[0] || flats[0]?.id || "";

  const activeFlat = useMemo(
    () => flats.find((f) => f.id === effectiveFlatId) ?? null,
    [flats, effectiveFlatId],
  );

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        // Non-managers must never query without a flat_id.
        if (!canManage && !effectiveFlatId) {
          setReadings([]);
          setTrend(null);
          return;
        }
        const [rRes, tRes, sRes] = await Promise.all([
          api.get<Page<UtilityReading>>(`/${utility}/readings`, {
            page: 1,
            limit: 30,
            flat_id: effectiveFlatId || undefined,
          }),
          effectiveFlatId
            ? api
                .get<ConsumptionTrend>(`/${utility}/trend/${effectiveFlatId}`, { months: 12 })
                .catch(() => null)
            : Promise.resolve(null),
          canManage
            ? api
                .get<SocietyConsumptionPoint[]>(`/${utility}/society-trend`, { months: 12 })
                .catch(() => [])
            : Promise.resolve([]),
        ]);
        setReadings(Array.isArray(rRes) ? rRes : rRes?.items ?? []);
        setTrend(tRes);
        setSocietyTrend(Array.isArray(sRes) ? sRes : []);
      } catch {
        setReadings([]);
        setTrend(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [utility, effectiveFlatId, canManage],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const openBulkEntry = async () => {
    setEntryOpen(true);
    setEntryLoading(true);
    setEntryError(null);
    setValues({});
    try {
      const rows = await api.get<PendingFlat[]>(`/${utility}/pending`);
      setPending(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setEntryError(e instanceof ApiError ? e.message : "Could not load pending flats.");
    } finally {
      setEntryLoading(false);
    }
  };

  const filledRows = pending
    .filter((f) => values[f.flat_id]?.trim())
    .map((f) => ({
      flat_id: f.flat_id,
      current_reading: values[f.flat_id].trim(),
    }));

  const saveBulkReadings = async () => {
    if (filledRows.length === 0) {
      setEntryError("Enter at least one closing reading.");
      return;
    }
    setSaving(true);
    setEntryError(null);
    try {
      await api.post(`/${utility}/readings/bulk`, {
        reading_date: readingDate.trim(),
        rows: filledRows,
      });
      setEntryOpen(false);
      toastSuccess("Readings saved", `Recorded ${filledRows.length} reading(s).`);
      await load(true);
    } catch (e) {
      setEntryError(e instanceof ApiError ? e.message : "Could not save readings.");
    } finally {
      setSaving(false);
    }
  };

  // Compute flat-level insights: highest month, lowest month, biggest jump (spike).
  const flatPoints = trend?.points ?? [];
  const flatInsights = useMemo(() => {
    if (flatPoints.length === 0) return null;
    let highest = flatPoints[0];
    let lowest = flatPoints[0];
    let biggestJump: { from: string; to: string; diff: number; pct: number | null } | null = null;

    for (let i = 0; i < flatPoints.length; i++) {
      const p = flatPoints[i];
      const val = toNum(p.consumption);
      if (val > toNum(highest.consumption)) highest = p;
      if (val < toNum(lowest.consumption)) lowest = p;
      if (i > 0) {
        const prev = flatPoints[i - 1];
        const prevVal = toNum(prev.consumption);
        const diff = val - prevVal;
        if (!biggestJump || diff > biggestJump.diff) {
          biggestJump = {
            from: prev.label,
            to: p.label,
            diff,
            pct: prevVal > 0 ? Math.round((diff / prevVal) * 1000) / 10 : null,
          };
        }
      }
    }
    return { highest, lowest, biggestJump };
  }, [flatPoints]);

  const maxFlatVal = useMemo(
    () => Math.max(1, ...flatPoints.map((p) => toNum(p.consumption))),
    [flatPoints],
  );

  // Society-level headline stats (for managers only, matching web UtilityPage.tsx)
  const socLatest = societyTrend.length ? toNum(societyTrend[societyTrend.length - 1].total) : null;
  const socPrev = societyTrend.length > 1 ? toNum(societyTrend[societyTrend.length - 2].total) : null;
  const socChange =
    socLatest != null && socPrev != null && socPrev > 0
      ? Math.round(((socLatest - socPrev) / socPrev) * 1000) / 10
      : null;
  const socTotal = societyTrend.reduce((s, p) => s + toNum(p.total), 0);
  const socAvg = societyTrend.length ? Math.round(socTotal / societyTrend.length) : null;
  const socPeak = societyTrend.length
    ? Math.max(...societyTrend.map((p) => toNum(p.total)))
    : null;
  const maxSoc = useMemo(
    () => Math.max(1, ...societyTrend.map((p) => toNum(p.total))),
    [societyTrend],
  );

  const changePct = trend?.change_pct == null ? null : toNum(trend.change_pct);
  const headline = canManage
    ? {
        latestLabel: "Society Latest",
        latestValue: socLatest == null ? "—" : `${fmtNum(socLatest)} ${unit}`,
        latestHint: societyTrend[societyTrend.length - 1]?.label ?? "No readings yet",
        change: socChange,
        changeHint: socPrev == null ? "No earlier round" : `was ${fmtNum(socPrev)} ${unit}`,
        avgValue: socAvg == null ? "—" : `${fmtNum(socAvg)} ${unit}`,
        avgHint: societyTrend.length ? `${societyTrend.length} round(s)` : "—",
        peakValue: socPeak == null ? "—" : `${fmtNum(socPeak)} ${unit}`,
      }
    : {
        latestLabel: "Latest Reading",
        latestValue: trend?.latest == null ? "—" : `${fmtNum(trend.latest)} ${unit}`,
        latestHint: flatPoints[flatPoints.length - 1]?.label ?? "No readings yet",
        change: changePct,
        changeHint:
          trend?.previous == null
            ? "No earlier reading yet"
            : `Last month: ${fmtNum(trend.previous)} ${unit}`,
        avgValue: trend ? `${fmtNum(trend.stats.average)} ${unit}` : "—",
        avgHint: trend ? `over ${trend.stats.readings} reading(s)` : "—",
        peakValue: trend ? `${fmtNum(trend.stats.highest)} ${unit}` : "—",
      };

  const showFlatPicker = canManage ? flats.length > 0 : flats.length > 1;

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
        {/* Flat Context Header for Flat Admins / Residents */}
        {!canManage ? (
          <View style={styles.contextBanner}>
            <Ionicons
              name={isElectricity ? "flash" : "water"}
              size={18}
              color={isElectricity ? theme.warning : theme.info}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.contextTitle}>
                {activeFlat ? `Flat ${activeFlat.flat_number}` : "Your Flat"} ·{" "}
                {isElectricity ? "Electricity" : "Water"} Usage
              </Text>
              <Text style={styles.contextSub}>
                Showing consumption, trend, and past month comparison for your flat only.
              </Text>
            </View>
          </View>
        ) : (
          <Pressable style={styles.addBtn} onPress={() => void openBulkEntry()}>
            <Ionicons
              name={isElectricity ? "flash-outline" : "water-outline"}
              size={16}
              color={theme.primaryForeground}
            />
            <Text style={styles.addBtnText}>Record Bulk Readings</Text>
          </Pressable>
        )}

        {/* Headline 4 Stat Cards (matches web UtilityPage.tsx) */}
        <View style={styles.statGrid}>
          <View style={styles.statCard}>
            <Text style={[styles.statVal, { color: theme.primary }]} numberOfLines={1} adjustsFontSizeToFit>
              {headline.latestValue}
            </Text>
            <Text style={styles.statLbl}>{headline.latestLabel}</Text>
            <Text style={styles.statHint}>{headline.latestHint}</Text>
          </View>
          <View style={styles.statCard}>
            <Text
              style={[
                styles.statVal,
                {
                  color:
                    headline.change == null
                      ? theme.info
                      : headline.change > 0
                        ? theme.warning
                        : theme.success,
                },
              ]}
            >
              {headline.change == null
                ? "—"
                : `${headline.change > 0 ? "+" : ""}${headline.change}%`}
            </Text>
            <Text style={styles.statLbl}>Change vs Last</Text>
            <Text style={styles.statHint}>{headline.changeHint}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statVal, { color: theme.info }]} numberOfLines={1} adjustsFontSizeToFit>
              {headline.avgValue}
            </Text>
            <Text style={styles.statLbl}>Average / Period</Text>
            <Text style={styles.statHint}>{headline.avgHint}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statVal, { color: theme.danger }]} numberOfLines={1} adjustsFontSizeToFit>
              {headline.peakValue}
            </Text>
            <Text style={styles.statLbl}>Highest Recorded</Text>
            <Text style={styles.statHint}>
              {!canManage && trend ? `Low: ${fmtNum(trend.stats.lowest)} ${unit}` : "Peak period"}
            </Text>
          </View>
        </View>

        {/* Flat Picker: NO "All Flats" option for flat admins/residents! */}
        {showFlatPicker ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {canManage ? (
              <Pressable style={[styles.chip, !flatId && styles.chipActive]} onPress={() => setFlatId("")}>
                <Text style={[styles.chipText, !flatId && styles.chipTextActive]}>All Flats</Text>
              </Pressable>
            ) : null}
            {flats.slice(0, 25).map((fl) => (
              <Pressable
                key={fl.id}
                style={[styles.chip, effectiveFlatId === fl.id && styles.chipActive]}
                onPress={() => setFlatId(fl.id)}
              >
                <Text style={[styles.chipText, effectiveFlatId === fl.id && styles.chipTextActive]}>
                  {fl.flat_number}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {/* Society Monthly Trend (managers only) */}
        {canManage && societyTrend.length > 0 ? (
          <View style={styles.trendCard}>
            <Text style={styles.sectionHeading}>Society Total ({unit})</Text>
            <View style={styles.barWrap}>
              {societyTrend.slice(-6).map((pt) => {
                const val = toNum(pt.total);
                const pct = Math.max(8, Math.round((val / maxSoc) * 100));
                return (
                  <View key={pt.reading_date} style={styles.barCol}>
                    <Text style={styles.barVal}>{val.toFixed(0)}</Text>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { height: `${pct}%`, backgroundColor: isElectricity ? theme.warning : theme.info },
                        ]}
                      />
                    </View>
                    <Text style={styles.barLbl}>{pt.label.slice(0, 3)}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Flat Consumption Trend Chart (for selected/own flat) */}
        {flatPoints.length > 0 ? (
          <View style={styles.trendCard}>
            <Text style={styles.sectionHeading}>
              {canManage && activeFlat
                ? `Flat ${activeFlat.flat_number} Trend (${unit})`
                : `Consumption Trend (${unit})`}
            </Text>
            <View style={styles.barWrap}>
              {flatPoints.slice(-8).map((pt, idx, arr) => {
                const val = toNum(pt.consumption);
                const pct = Math.max(8, Math.round((val / maxFlatVal) * 100));
                const isHigh = flatInsights && pt.reading_date === flatInsights.highest.reading_date;
                const isLow = flatInsights && pt.reading_date === flatInsights.lowest.reading_date;
                const barColor = isHigh
                  ? theme.danger
                  : isLow
                    ? theme.success
                    : idx === arr.length - 1
                      ? theme.primary
                      : isElectricity
                        ? theme.warning
                        : theme.info;
                return (
                  <View key={pt.reading_date} style={styles.barCol}>
                    <Text style={styles.barVal}>{val.toFixed(0)}</Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { height: `${pct}%`, backgroundColor: barColor }]} />
                    </View>
                    <Text style={styles.barLbl}>{pt.label.slice(0, 3)}</Text>
                  </View>
                );
              })}
            </View>
            <View style={styles.legendRow}>
              <LegendDot color={theme.danger} label="Highest" styles={styles} />
              <LegendDot color={theme.success} label="Lowest" styles={styles} />
              <LegendDot color={theme.primary} label="Latest" styles={styles} />
            </View>
          </View>
        ) : null}

        {/* Where it went High / Low / Past Month Insights */}
        {flatInsights ? (
          <View style={styles.insightCard}>
            <Text style={styles.sectionHeading}>Consumption Insights</Text>
            <View style={styles.insightRow}>
              <Ionicons name="arrow-up-circle" size={18} color={theme.danger} />
              <Text style={styles.insightText}>
                <Text style={styles.bold}>Highest: </Text>
                {flatInsights.highest.label} ({fmtNum(flatInsights.highest.consumption)} {unit})
              </Text>
            </View>
            <View style={styles.insightRow}>
              <Ionicons name="arrow-down-circle" size={18} color={theme.success} />
              <Text style={styles.insightText}>
                <Text style={styles.bold}>Lowest: </Text>
                {flatInsights.lowest.label} ({fmtNum(flatInsights.lowest.consumption)} {unit})
              </Text>
            </View>
            {trend?.previous != null ? (
              <View style={styles.insightRow}>
                <Ionicons name="time" size={18} color={theme.info} />
                <Text style={styles.insightText}>
                  <Text style={styles.bold}>Past Month: </Text>
                  {fmtNum(trend.previous)} {unit} → Latest: {fmtNum(trend.latest)} {unit}
                  {changePct != null ? ` (${changePct > 0 ? "+" : ""}${changePct}%)` : ""}
                </Text>
              </View>
            ) : null}
            {flatInsights.biggestJump && flatInsights.biggestJump.diff > 0 ? (
              <View style={styles.insightRow}>
                <Ionicons name="warning" size={18} color={theme.warning} />
                <Text style={styles.insightText}>
                  <Text style={styles.bold}>Biggest Jump: </Text>
                  {flatInsights.biggestJump.from} → {flatInsights.biggestJump.to} (+
                  {fmtNum(flatInsights.biggestJump.diff)} {unit}
                  {flatInsights.biggestJump.pct != null ? `, +${flatInsights.biggestJump.pct}%` : ""})
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.sectionHeading}>Reading History ({readings.length})</Text>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 28 }} />
        ) : readings.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name={isElectricity ? "flash-outline" : "water-outline"} size={32} color={theme.textMuted} />
            <Text style={styles.emptyText}>No readings recorded yet.</Text>
          </View>
        ) : (
          readings.map((r, idx) => {
            const cur = toNum(r.consumption);
            const older = readings[idx + 1] ? toNum(readings[idx + 1].consumption) : null;
            const delta = older != null ? cur - older : null;
            return (
              <View key={r.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <View>
                    <Text style={styles.flatTitle}>
                      {canManage ? `Flat ${r.flat_number ?? "—"} · ` : ""}
                      {r.reading_date}
                    </Text>
                    <Text style={styles.mono}>
                      {fmtNum(r.previous_reading)} → {fmtNum(r.current_reading)} {unit}
                      {r.source ? ` · ${r.source}` : ""}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.consumption, { color: isElectricity ? theme.warning : theme.info }]}>
                      {fmtNum(r.consumption)} {unit}
                    </Text>
                    {delta != null && delta !== 0 ? (
                      <Text
                        style={[
                          styles.deltaText,
                          { color: delta > 0 ? theme.danger : theme.success },
                        ]}
                      >
                        {delta > 0 ? "▲ +" : "▼ "}
                        {fmtNum(Math.abs(delta))} {unit}
                      </Text>
                    ) : null}
                    {isElectricity && r.amount != null ? (
                      <Text style={styles.meta}>₹{toNum(r.amount).toLocaleString("en-IN")}</Text>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {canManage ? (
        <Modal visible={entryOpen} transparent animationType="slide" onRequestClose={() => setEntryOpen(false)}>
          <View style={styles.modalBackdrop}>
            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.modalTitle}>
                  Record {isElectricity ? "Electricity" : "Water"} Readings
                </Text>
                <Pressable onPress={() => setEntryOpen(false)}>
                  <Ionicons name="close" size={22} color={theme.textMuted} />
                </Pressable>
              </View>
              {entryError ? <Text style={styles.errorBox}>{entryError}</Text> : null}
              <Text style={styles.label}>Reading Date (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} value={readingDate} onChangeText={setReadingDate} />

              {entryLoading ? (
                <ActivityIndicator size="large" color={theme.primary} style={{ marginVertical: 20 }} />
              ) : pending.length === 0 ? (
                <Text style={[styles.emptyText, { marginVertical: 16 }]}>No flats awaiting readings.</Text>
              ) : (
                pending.map((pf) => (
                  <View key={pf.flat_id} style={styles.pendingRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.flatTitle}>{pf.flat_number}</Text>
                      <Text style={styles.meta}>
                        Prev: {pf.last_reading ?? 0} {unit}
                      </Text>
                    </View>
                    <TextInput
                      style={styles.readingInput}
                      value={values[pf.flat_id] ?? ""}
                      onChangeText={(txt) => setValues((prev) => ({ ...prev, [pf.flat_id]: txt }))}
                      keyboardType="decimal-pad"
                      placeholder={String(pf.last_reading ?? 0)}
                      placeholderTextColor={theme.textMuted}
                    />
                  </View>
                ))
              )}

              <View style={styles.modalActions}>
                <Pressable style={styles.cancelBtn} onPress={() => setEntryOpen(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.saveBtn, (saving || filledRows.length === 0) && { opacity: 0.6 }]}
                  disabled={saving || filledRows.length === 0}
                  onPress={() => void saveBulkReadings()}
                >
                  <Text style={styles.saveText}>
                    {saving ? "Saving…" : `Save (${filledRows.length})`}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function LegendDot({
  color,
  label,
  styles,
}: {
  color: string;
  label: string;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    contextBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.border,
      padding: 12,
      marginBottom: 12,
    },
    contextTitle: { fontSize: 14, fontWeight: "700", color: theme.text },
    contextSub: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    addBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: theme.primary, borderRadius: 8, paddingVertical: 11, marginBottom: 12 },
    addBtnText: { fontSize: 13, fontWeight: "700", color: theme.primaryForeground },
    statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 12 },
    statCard: {
      width: "48%",
      backgroundColor: theme.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.border,
      padding: 12,
    },
    statVal: { fontSize: 17, fontWeight: "700" },
    statLbl: { fontSize: 11, color: theme.text, marginTop: 3, fontWeight: "600" },
    statHint: { fontSize: 10, color: theme.textMuted, marginTop: 1 },
    chipRow: { gap: 8, paddingBottom: 12 },
    chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface },
    chipActive: { borderColor: theme.primary, backgroundColor: theme.primarySubtle },
    chipText: { fontSize: 12, color: theme.textMuted },
    chipTextActive: { color: theme.primary, fontWeight: "700" },
    trendCard: { backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 14, marginBottom: 12 },
    barWrap: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 118, marginTop: 6, gap: 6 },
    barCol: { flex: 1, alignItems: "center", height: "100%", justifyContent: "flex-end" },
    barVal: { fontSize: 9, color: theme.textMuted, marginBottom: 3 },
    barTrack: { width: "70%", height: 78, backgroundColor: theme.surfaceAlt, borderRadius: 4, justifyContent: "flex-end", overflow: "hidden" },
    barFill: { width: "100%", borderRadius: 4 },
    barLbl: { fontSize: 10, color: theme.textMuted, marginTop: 3 },
    legendRow: { flexDirection: "row", justifyContent: "center", gap: 14, marginTop: 10 },
    legendText: { fontSize: 10, color: theme.textMuted, fontWeight: "600" },
    insightCard: {
      backgroundColor: theme.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 14,
      gap: 8,
    },
    insightRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    insightText: { fontSize: 12, color: theme.text, flex: 1 },
    bold: { fontWeight: "700" },
    sectionHeading: { fontSize: 12, fontWeight: "700", color: theme.textMuted, textTransform: "uppercase", marginBottom: 8 },
    card: { backgroundColor: theme.surface, borderRadius: 10, borderWidth: 1, borderColor: theme.border, padding: 14, marginBottom: 10 },
    rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    flatTitle: { fontSize: 14, fontWeight: "700", color: theme.text },
    meta: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
    mono: { fontFamily: "monospace", fontSize: 11, color: theme.textMuted, marginTop: 3 },
    consumption: { fontSize: 15, fontWeight: "700" },
    deltaText: { fontSize: 10, fontWeight: "700", marginTop: 1 },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalScroll: { maxHeight: "90%" },
    modalCard: { backgroundColor: theme.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 34 },
    modalTitle: { fontSize: 16, fontWeight: "700", color: theme.text, flex: 1 },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    input: { backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: theme.text },
    pendingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border },
    readingInput: { width: 100, backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, fontSize: 14, color: theme.text, textAlign: "right" },
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 8, borderRadius: 6, marginTop: 8 },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, backgroundColor: theme.primary, alignItems: "center" },
    saveText: { fontSize: 14, fontWeight: "700", color: theme.primaryForeground },
  });
