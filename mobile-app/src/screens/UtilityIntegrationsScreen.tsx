import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import { api, ApiError } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { Flat, Page } from "../types";

type UtilityType = "WATER" | "ELECTRICITY" | "GAS";
type SyncMode = "MANUAL" | "AUTO" | "HYBRID";
type AdapterType = "GENERIC_REST" | "WEBHOOK";
type AuthType = "NONE" | "BEARER" | "API_KEY" | "BASIC";
type SyncFreq = "HOURLY" | "DAILY" | "MONTHLY";

interface IntegrationConfig {
  utility_type: UtilityType;
  mode: SyncMode;
  adapter: AdapterType;
  endpoint_url: string | null;
  auth_type: AuthType;
  auth_header: string;
  auth_secret_masked: string | null;
  webhook_secret_masked: string | null;
  webhook_path: string;
  field_mapping: Record<string, string>;
  sync_frequency: SyncFreq;
  is_enabled: boolean;
  last_synced_at: string | null;
  last_sync_status: string | null;
  allowed_by_platform: boolean;
}

interface MeterMapping {
  id: string;
  flat_id: string;
  flat_number: string | null;
  utility_type: UtilityType;
  meter_number: string;
  label: string | null;
  unit: string | null;
}

interface SyncLog {
  id: string;
  utility_type: UtilityType;
  trigger: string;
  status: string;
  records_received: number;
  records_saved: number;
  records_skipped: number;
  records_failed: number;
  started_at: string | null;
}

const TABS: { type: UtilityType; label: string; unit: string }[] = [
  { type: "WATER", label: "Water", unit: "KL" },
  { type: "ELECTRICITY", label: "Electricity", unit: "kWh" },
  { type: "GAS", label: "Gas", unit: "SCM" },
];

export function UtilityIntegrationsScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [active, setActive] = useState<UtilityType>("WATER");
  const [configs, setConfigs] = useState<IntegrationConfig[]>([]);
  const [meters, setMeters] = useState<MeterMapping[]>([]);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Editable config fields
  const [mode, setMode] = useState<SyncMode>("MANUAL");
  const [adapter, setAdapter] = useState<AdapterType>("GENERIC_REST");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [authType, setAuthType] = useState<AuthType>("NONE");
  const [authHeader, setAuthHeader] = useState("Authorization");
  const [authSecret, setAuthSecret] = useState("");
  const [mappingText, setMappingText] = useState("{}");
  const [syncFrequency, setSyncFrequency] = useState<SyncFreq>("DAILY");
  const [isEnabled, setIsEnabled] = useState(false);
  const [freshSecret, setFreshSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Meter mapping inputs
  const [meterFlatId, setMeterFlatId] = useState("");
  const [meterNumber, setMeterNumber] = useState("");
  const [meterLabel, setMeterLabel] = useState("");

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [cfgs, mtrs, lgs, flatPage] = await Promise.all([
        api.get<IntegrationConfig[]>("/utility-integrations/configs"),
        api.get<MeterMapping[]>("/utility-integrations/meters"),
        api.get<SyncLog[]>("/utility-integrations/logs", { limit: 30 }),
        api.get<Page<Flat>>("/flats", { limit: 100 }),
      ]);
      setConfigs(Array.isArray(cfgs) ? cfgs : []);
      setMeters(Array.isArray(mtrs) ? mtrs : []);
      setLogs(Array.isArray(lgs) ? lgs : []);
      const fItems = Array.isArray(flatPage) ? flatPage : flatPage?.items ?? [];
      setFlats(fItems);
      setMeterFlatId((cur) => cur || fItems[0]?.id || "");
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load utility integrations.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const currentCfg = useMemo(
    () => configs.find((c) => c.utility_type === active),
    [configs, active],
  );

  useEffect(() => {
    if (!currentCfg) return;
    setMode(currentCfg.mode);
    setAdapter(currentCfg.adapter);
    setEndpointUrl(currentCfg.endpoint_url ?? "");
    setAuthType(currentCfg.auth_type);
    setAuthHeader(currentCfg.auth_header || "Authorization");
    setAuthSecret(currentCfg.auth_secret_masked ?? "");
    setMappingText(JSON.stringify(currentCfg.field_mapping ?? {}, null, 2));
    setSyncFrequency(currentCfg.sync_frequency);
    setIsEnabled(currentCfg.is_enabled);
    setFreshSecret(null);
    setNotice(null);
  }, [currentCfg]);

  const saveConfig = async () => {
    setError(null);
    setNotice(null);
    let parsedMapping: Record<string, string> = {};
    try {
      parsedMapping = JSON.parse(mappingText || "{}");
    } catch {
      setError("Field mapping must be valid JSON.");
      return;
    }
    setBusy(true);
    try {
      const updated = await api.put<IntegrationConfig>(
        `/utility-integrations/configs/${active}`,
        {
          mode,
          adapter,
          endpoint_url: endpointUrl.trim() || null,
          auth_type: authType,
          auth_header: authHeader.trim() || "Authorization",
          auth_secret: authSecret || null,
          field_mapping: parsedMapping,
          sync_frequency: syncFrequency,
          is_enabled: isEnabled,
        },
      );
      setConfigs((prev) => prev.map((c) => (c.utility_type === active ? updated : c)));
      setNotice("Configuration saved.");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save configuration.");
    } finally {
      setBusy(false);
    }
  };

  const rotateSecret = async () => {
    setError(null);
    try {
      const res = await api.post<{ webhook_secret: string }>(
        `/utility-integrations/configs/${active}/rotate-webhook-secret`,
      );
      setFreshSecret(res.webhook_secret);
      setNotice("New webhook secret generated. Copy it now.");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not rotate secret.");
    }
  };

  const testConnection = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ ok: boolean; message: string }>(
        `/utility-integrations/configs/${active}/test`,
      );
      if (res.ok) setNotice(res.message);
      else setError(res.message);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Connection test failed.");
    } finally {
      setBusy(false);
    }
  };

  const syncNow = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const log = await api.post<SyncLog>(`/utility-integrations/configs/${active}/sync`);
      setLogs((prev) => [log, ...prev]);
      setNotice(
        `Sync ${log.status.toLowerCase()}: ${log.records_saved} saved, ${log.records_skipped} skipped, ${log.records_failed} failed.`,
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Sync failed.");
    } finally {
      setBusy(false);
    }
  };

  const addMeter = async () => {
    if (!meterFlatId || !meterNumber.trim()) {
      setError("Select a flat and enter a meter number.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const tab = TABS.find((t) => t.type === active);
      const created = await api.post<MeterMapping>("/utility-integrations/meters", {
        flat_id: meterFlatId,
        utility_type: active,
        meter_number: meterNumber.trim(),
        label: meterLabel.trim() || null,
        unit: tab?.unit ?? null,
      });
      setMeters((prev) => [...prev.filter((m) => m.id !== created.id), created]);
      setMeterNumber("");
      setMeterLabel("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not map meter.");
    } finally {
      setBusy(false);
    }
  };

  const deleteMeter = (id: string) => {
    Alert.alert("Remove meter mapping?", "This disconnects the meter from the flat.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/utility-integrations/meters/${id}`);
              setMeters((prev) => prev.filter((m) => m.id !== id));
            } catch (e) {
              setError(e instanceof ApiError ? e.message : "Could not delete mapping.");
            }
          })();
        },
      },
    ]);
  };

  const tabMeters = meters.filter((m) => m.utility_type === active);
  const tabLogs = logs.filter((l) => l.utility_type === active);

  return (
    <View style={styles.flex}>
      <View style={styles.segmentWrap}>
        <View style={styles.segment}>
          {TABS.map((t) => (
            <Pressable
              key={t.type}
              style={[styles.segBtn, active === t.type && styles.segActive]}
              onPress={() => setActive(t.type)}
            >
              <Text style={[styles.segText, active === t.type && styles.segTextActive]}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAll(true)} colors={[theme.primary]} tintColor={theme.primary} />}
      >
        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
        ) : (
          <>
            {error ? <Text style={styles.errorBox}>{error}</Text> : null}
            {notice ? <Text style={styles.noticeBox}>{notice}</Text> : null}

            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{active} Integration</Text>
                <Switch value={isEnabled} onValueChange={setIsEnabled} trackColor={{ true: theme.primary }} />
              </View>

              <Text style={styles.label}>Sync Mode</Text>
              <View style={styles.wrapRow}>
                {(["MANUAL", "AUTO", "HYBRID"] as SyncMode[]).map((m) => (
                  <Pressable key={m} style={[styles.chip, mode === m && styles.chipActive]} onPress={() => setMode(m)}>
                    <Text style={[styles.chipText, mode === m && styles.chipTextActive]}>{m}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Adapter</Text>
              <View style={styles.wrapRow}>
                {(["GENERIC_REST", "WEBHOOK"] as AdapterType[]).map((a) => (
                  <Pressable key={a} style={[styles.chip, adapter === a && styles.chipActive]} onPress={() => setAdapter(a)}>
                    <Text style={[styles.chipText, adapter === a && styles.chipTextActive]}>{a}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Frequency</Text>
              <View style={styles.wrapRow}>
                {(["HOURLY", "DAILY", "MONTHLY"] as SyncFreq[]).map((fr) => (
                  <Pressable key={fr} style={[styles.chip, syncFrequency === fr && styles.chipActive]} onPress={() => setSyncFrequency(fr)}>
                    <Text style={[styles.chipText, syncFrequency === fr && styles.chipTextActive]}>{fr}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Endpoint URL</Text>
              <TextInput
                style={styles.input}
                value={endpointUrl}
                onChangeText={setEndpointUrl}
                autoCapitalize="none"
                placeholder="https://provider.example/readings"
                placeholderTextColor={theme.textMuted}
              />

              <Text style={styles.label}>Auth Type</Text>
              <View style={styles.wrapRow}>
                {(["NONE", "BEARER", "API_KEY", "BASIC"] as AuthType[]).map((at) => (
                  <Pressable key={at} style={[styles.chip, authType === at && styles.chipActive]} onPress={() => setAuthType(at)}>
                    <Text style={[styles.chipText, authType === at && styles.chipTextActive]}>{at}</Text>
                  </Pressable>
                ))}
              </View>

              {authType !== "NONE" ? (
                <>
                  <Text style={styles.label}>Auth Header</Text>
                  <TextInput style={styles.input} value={authHeader} onChangeText={setAuthHeader} />
                  <Text style={styles.label}>Auth Secret</Text>
                  <TextInput style={styles.input} value={authSecret} onChangeText={setAuthSecret} secureTextEntry />
                </>
              ) : null}

              <Text style={styles.label}>Field Mapping (JSON)</Text>
              <TextInput
                style={[styles.input, { height: 78, textAlignVertical: "top", fontFamily: "monospace", fontSize: 12 }]}
                value={mappingText}
                onChangeText={setMappingText}
                multiline
              />

              {freshSecret ? (
                <Text style={styles.secretBox} selectable>Webhook Secret: {freshSecret}</Text>
              ) : null}

              <View style={styles.btnGrid}>
                <Pressable style={styles.primaryBtn} disabled={busy} onPress={() => void saveConfig()}>
                  <Text style={styles.primaryBtnText}>Save Config</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} disabled={busy} onPress={() => void testConnection()}>
                  <Text style={styles.secondaryBtnText}>Test</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} disabled={busy} onPress={() => void syncNow()}>
                  <Text style={styles.secondaryBtnText}>Sync Now</Text>
                </Pressable>
                <Pressable style={styles.secondaryBtn} disabled={busy} onPress={() => void rotateSecret()}>
                  <Text style={styles.secondaryBtnText}>Rotate Key</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Meter Mappings ({tabMeters.length})</Text>
              <Text style={styles.label}>Flat</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {flats.slice(0, 25).map((fl) => (
                  <Pressable key={fl.id} style={[styles.chip, meterFlatId === fl.id && styles.chipActive]} onPress={() => setMeterFlatId(fl.id)}>
                    <Text style={[styles.chipText, meterFlatId === fl.id && styles.chipTextActive]}>{fl.flat_number}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={meterNumber}
                  onChangeText={setMeterNumber}
                  placeholder="Meter #"
                  placeholderTextColor={theme.textMuted}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={meterLabel}
                  onChangeText={setMeterLabel}
                  placeholder="Label (opt)"
                  placeholderTextColor={theme.textMuted}
                />
              </View>
              <Pressable style={[styles.primaryBtn, { marginTop: 10 }]} disabled={busy} onPress={() => void addMeter()}>
                <Text style={styles.primaryBtnText}>Add Meter Mapping</Text>
              </Pressable>

              {tabMeters.map((m) => (
                <View key={m.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>
                      {m.meter_number} {m.label ? `· ${m.label}` : ""}
                    </Text>
                    <Text style={styles.meta}>Flat {m.flat_number ?? m.flat_id}</Text>
                  </View>
                  <Pressable onPress={() => deleteMeter(m.id)}>
                    <Ionicons name="trash-outline" size={17} color={theme.danger} />
                  </Pressable>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Recent Sync Logs ({tabLogs.length})</Text>
              {tabLogs.length === 0 ? (
                <Text style={[styles.meta, { marginTop: 6 }]}>No sync runs yet.</Text>
              ) : (
                tabLogs.map((l) => (
                  <View key={l.id} style={styles.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle}>{l.status} · {l.trigger}</Text>
                      <Text style={styles.meta}>
                        Saved {l.records_saved} · Skipped {l.records_skipped} · Failed {l.records_failed}
                      </Text>
                    </View>
                    <Text style={styles.mono}>{(l.started_at ?? "").slice(0, 10)}</Text>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (theme: ResolvedTheme) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    segmentWrap: { paddingHorizontal: 16, paddingTop: 12 },
    segment: { flexDirection: "row", backgroundColor: theme.surface, borderRadius: 10, padding: 3, borderWidth: 1, borderColor: theme.border },
    segBtn: { flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: 7 },
    segActive: { backgroundColor: theme.primary },
    segText: { fontSize: 12, fontWeight: "600", color: theme.textMuted },
    segTextActive: { color: theme.primaryForeground },
    card: { backgroundColor: theme.surface, borderRadius: Math.max(10, theme.radius), borderWidth: 1, borderColor: theme.border, padding: 14, marginBottom: 12 },
    cardTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
    rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    input: { backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, color: theme.text },
    wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    chipRow: { gap: 8, paddingVertical: 2 },
    chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface },
    chipActive: { borderColor: theme.primary, backgroundColor: theme.primarySubtle },
    chipText: { fontSize: 11, color: theme.textMuted },
    chipTextActive: { color: theme.primary, fontWeight: "700" },
    btnGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
    primaryBtn: { backgroundColor: theme.primary, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10, alignItems: "center" },
    primaryBtnText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    secondaryBtn: { backgroundColor: theme.primarySubtle, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, alignItems: "center" },
    secondaryBtnText: { fontSize: 12, fontWeight: "700", color: theme.primary },
    listRow: { flexDirection: "row", alignItems: "center", paddingVertical: 9, borderTopWidth: 1, borderTopColor: theme.border, marginTop: 6 },
    itemTitle: { fontSize: 13, fontWeight: "600", color: theme.text },
    meta: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    mono: { fontFamily: "monospace", fontSize: 11, color: theme.textMuted },
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 9, borderRadius: 8, marginBottom: 10 },
    noticeBox: { fontSize: 12, color: theme.success, backgroundColor: theme.successSubtle, padding: 9, borderRadius: 8, marginBottom: 10 },
    secretBox: { fontFamily: "monospace", fontSize: 11, color: theme.primary, backgroundColor: theme.primarySubtle, padding: 9, borderRadius: 8, marginTop: 10 },
  });
