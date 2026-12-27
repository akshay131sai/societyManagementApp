import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { api, ApiError } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type {
  Block,
  Building,
  CustomVarV2,
  FieldSpec,
  Flat,
  FormulaLinkV2,
  Page,
  SavedFormulaV2,
  UpcomingBillV2,
} from "../types";

export function BillBuilderV2Screen({ onOpenBillsV2 }: { onOpenBillsV2?: () => void }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [tab, setTab] = useState<"formulas" | "variables" | "upcoming">("formulas");
  const [formulas, setFormulas] = useState<SavedFormulaV2[]>([]);
  const [variables, setVariables] = useState<CustomVarV2[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingBillV2[]>([]);
  const [fields, setFields] = useState<FieldSpec[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Formula modal
  const [formulaModal, setFormulaModal] = useState<{ open: boolean; editing: SavedFormulaV2 | null }>({
    open: false,
    editing: null,
  });
  const [fName, setFName] = useState("");
  const [fDesc, setFDesc] = useState("");
  const [fKeys, setFKeys] = useState<Set<string>>(new Set());

  // Custom variable modal
  const [varModalOpen, setVarModalOpen] = useState(false);
  const [vKey, setVKey] = useState("");
  const [vLabel, setVLabel] = useState("");
  const [vValue, setVValue] = useState("");

  // Link & schedule modal
  const [linkingFormula, setLinkingFormula] = useState<SavedFormulaV2 | null>(null);
  const [links, setLinks] = useState<FormulaLinkV2[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [scope, setScope] = useState<FormulaLinkV2["scope"]>("ALL");
  const [buildingId, setBuildingId] = useState("");
  const [blockId, setBlockId] = useState("");
  const [flatType, setFlatType] = useState("");
  const [selectedFlatIds, setSelectedFlatIds] = useState<Set<string>>(new Set());
  const [durationType, setDurationType] = useState<FormulaLinkV2["duration_type"]>("MONTHLY");
  const [billingDay, setBillingDay] = useState("1");
  const [specificDate, setSpecificDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [fm, vr, up, fl] = await Promise.all([
        api.get<SavedFormulaV2[]>("/bill-builder-v2/formulas").catch(() => []),
        api.get<CustomVarV2[]>("/bill-builder-v2/variables").catch(() => []),
        api.get<UpcomingBillV2[]>("/bill-builder-v2/upcoming").catch(() => []),
        api.get<FieldSpec[]>("/billing/fields").catch(() => []),
      ]);
      setFormulas(Array.isArray(fm) ? fm : []);
      setVariables(Array.isArray(vr) ? vr : []);
      setUpcoming(Array.isArray(up) ? up : []);
      setFields(Array.isArray(fl) ? fl : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openFormulaEditor = (f?: SavedFormulaV2) => {
    setError(null);
    setFName(f?.name ?? "");
    setFDesc(f?.description ?? "");
    setFKeys(new Set(f?.selected_keys ?? []));
    setFormulaModal({ open: true, editing: f ?? null });
  };

  const saveFormula = async () => {
    if (!fName.trim()) {
      setError("Enter a formula name.");
      return;
    }
    setSaving(true);
    setError(null);
    const editing = formulaModal.editing;
    try {
      const payload = {
        name: fName.trim(),
        description: fDesc.trim() || null,
        selected_keys: Array.from(fKeys),
        nodes: editing?.nodes ?? [],
        edges: editing?.edges ?? [],
        return_preview: editing?.return_preview ?? null,
      };
      if (editing) {
        await api.patch(`/bill-builder-v2/formulas/${editing.id}`, payload);
      } else {
        await api.post("/bill-builder-v2/formulas", payload);
      }
      setFormulaModal({ open: false, editing: null });
      await load(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save formula.");
    } finally {
      setSaving(false);
    }
  };

  const deleteFormula = (f: SavedFormulaV2) => {
    Alert.alert(`Delete "${f.name}"?`, "This removes the saved formula.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/bill-builder-v2/formulas/${f.id}`);
              await load(true);
            } catch (e) {
              Alert.alert("Could not delete", e instanceof ApiError ? e.message : "Request failed.");
            }
          })();
        },
      },
    ]);
  };

  const saveVariable = async () => {
    if (!vKey.trim() || !vLabel.trim() || !vValue.trim()) {
      setError("Key, label, and value are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.post("/bill-builder-v2/variables", {
        key: vKey.trim(),
        label: vLabel.trim(),
        value: vValue.trim(),
      });
      setVarModalOpen(false);
      setVKey("");
      setVLabel("");
      setVValue("");
      await load(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save custom value.");
    } finally {
      setSaving(false);
    }
  };

  const deleteVariable = (v: CustomVarV2) => {
    Alert.alert(`Delete "${v.label}"?`, "This removes the custom variable.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await api.delete(`/bill-builder-v2/variables/${v.id}`);
              await load(true);
            } catch (e) {
              Alert.alert("Could not delete", e instanceof ApiError ? e.message : "Request failed.");
            }
          })();
        },
      },
    ]);
  };

  const openLinking = async (f: SavedFormulaV2) => {
    setLinkingFormula(f);
    setError(null);
    setScope("ALL");
    setSelectedFlatIds(new Set());
    try {
      const [lk, b, blk, fl] = await Promise.all([
        api.get<FormulaLinkV2[]>(`/bill-builder-v2/formulas/${f.id}/links`),
        api.get<Building[]>("/buildings"),
        api.get<Block[]>("/blocks"),
        api.get<Page<Flat>>("/flats", { limit: 200 }),
      ]);
      setLinks(Array.isArray(lk) ? lk : []);
      setBuildings(b);
      setBlocks(blk);
      const flatItems = Array.isArray(fl) ? fl : fl?.items ?? [];
      setFlats(flatItems);
      setBuildingId(b[0]?.id ?? "");
      setBlockId(blk[0]?.id ?? "");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load linking data.");
    }
  };

  const createLink = async () => {
    if (!linkingFormula) return;
    setSaving(true);
    setError(null);
    try {
      await api.post(`/bill-builder-v2/formulas/${linkingFormula.id}/links`, {
        scope,
        building_id: scope === "BUILDING" || scope === "BLOCK" ? buildingId || null : null,
        block_id: scope === "BLOCK" ? blockId || null : null,
        flat_type: scope === "FLAT_TYPE" ? flatType.trim() || null : null,
        flat_ids: scope === "FLAT" ? Array.from(selectedFlatIds) : [],
        duration_type: durationType,
        billing_day: durationType !== "SPECIFIC_DAY" ? Number(billingDay) || 1 : null,
        specific_date: durationType === "SPECIFIC_DAY" ? specificDate.trim() || null : null,
      });
      const lk = await api.get<FormulaLinkV2[]>(`/bill-builder-v2/formulas/${linkingFormula.id}/links`);
      setLinks(Array.isArray(lk) ? lk : []);
      await load(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save link.");
    } finally {
      setSaving(false);
    }
  };

  const deleteLink = async (linkId: string) => {
    if (!linkingFormula) return;
    try {
      await api.delete(`/bill-builder-v2/links/${linkId}`);
      setLinks((prev) => prev.filter((l) => l.id !== linkId));
      await load(true);
    } catch (e) {
      Alert.alert("Could not remove link", e instanceof ApiError ? e.message : "Request failed.");
    }
  };

  const generateFromLink = async (linkId: string) => {
    setSaving(true);
    try {
      const created = await api.post<unknown[]>(`/bill-builder-v2/links/${linkId}/generate-bills`, {});
      Alert.alert(
        "Bills generated",
        `Generated ${Array.isArray(created) ? created.length : 0} bill(s) in Bills V2.`,
        [
          { text: "OK" },
          ...(onOpenBillsV2 ? [{ text: "Open Bills V2", onPress: onOpenBillsV2 }] : []),
        ],
      );
    } catch (e) {
      Alert.alert("Generation failed", e instanceof ApiError ? e.message : "Request failed.");
    } finally {
      setSaving(false);
    }
  };

  const flatTypes = useMemo(() => {
    const s = new Set<string>();
    for (const f of flats) if (f.flat_type) s.add(f.flat_type);
    return Array.from(s).sort();
  }, [flats]);

  return (
    <View style={styles.flex}>
      <View style={styles.segmentWrap}>
        <View style={styles.segment}>
          {[
            { key: "formulas", label: `Formulas (${formulas.length})` },
            { key: "variables", label: `Values (${variables.length})` },
            { key: "upcoming", label: `Upcoming (${upcoming.length})` },
          ].map((t) => (
            <Pressable
              key={t.key}
              style={[styles.segBtn, tab === t.key && styles.segActive]}
              onPress={() => setTab(t.key as typeof tab)}
            >
              <Text style={[styles.segText, tab === t.key && styles.segTextActive]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} colors={[theme.primary]} tintColor={theme.primary} />}
      >
        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
        ) : tab === "formulas" ? (
          <>
            <Pressable style={styles.addBtn} onPress={() => openFormulaEditor()}>
              <Ionicons name="add" size={16} color={theme.primaryForeground} />
              <Text style={styles.addBtnText}>New Formula</Text>
            </Pressable>
            {formulas.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="git-branch-outline" size={32} color={theme.textMuted} />
                <Text style={styles.emptyText}>No saved V2 formulas yet.</Text>
              </View>
            ) : (
              formulas.map((f) => (
                <View key={f.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{f.name}</Text>
                  {f.description ? <Text style={styles.meta}>{f.description}</Text> : null}
                  <Text style={styles.meta}>
                    {f.selected_keys?.length ?? 0} keyword(s) · {f.nodes?.length ?? 0} node(s)
                  </Text>
                  <View style={styles.actionsRow}>
                    <Pressable style={styles.secondarySmall} onPress={() => openFormulaEditor(f)}>
                      <Text style={styles.secondarySmallText}>Edit</Text>
                    </Pressable>
                    <Pressable style={styles.primarySmall} onPress={() => void openLinking(f)}>
                      <Text style={styles.primarySmallText}>Link &amp; Schedule</Text>
                    </Pressable>
                    <Pressable style={styles.iconBtn} onPress={() => deleteFormula(f)}>
                      <Ionicons name="trash-outline" size={17} color={theme.danger} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </>
        ) : tab === "variables" ? (
          <>
            <Pressable
              style={styles.addBtn}
              onPress={() => {
                setError(null);
                setVarModalOpen(true);
              }}
            >
              <Ionicons name="add" size={16} color={theme.primaryForeground} />
              <Text style={styles.addBtnText}>Add Custom Key / Value</Text>
            </Pressable>
            {variables.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>No custom values yet.</Text>
              </View>
            ) : (
              variables.map((v) => (
                <View key={v.id} style={[styles.card, styles.rowBetween]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{v.label}</Text>
                    <Text style={styles.mono}>{v.key}</Text>
                  </View>
                  <Text style={styles.valText}>{v.value}</Text>
                  <Pressable style={styles.iconBtn} onPress={() => deleteVariable(v)}>
                    <Ionicons name="trash-outline" size={17} color={theme.danger} />
                  </Pressable>
                </View>
              ))
            )}
          </>
        ) : upcoming.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="calendar-outline" size={32} color={theme.textMuted} />
            <Text style={styles.emptyText}>No upcoming bills scheduled.</Text>
          </View>
        ) : (
          upcoming.map((u, i) => (
            <View key={u.link_id ?? String(i)} style={styles.card}>
              <Text style={styles.cardTitle}>{u.formula_name}</Text>
              <Text style={styles.meta}>
                {u.duration_type}
                {u.billing_day ? ` · Day ${u.billing_day}` : ""}
                {u.specific_date ? ` · ${u.specific_date}` : ""}
              </Text>
              {u.next_run_date ? <Text style={styles.mono}>Next: {u.next_run_date}</Text> : null}
            </View>
          ))
        )}
      </ScrollView>

      {/* Formula Edit Modal */}
      <Modal visible={formulaModal.open} transparent animationType="slide" onRequestClose={() => setFormulaModal({ open: false, editing: null })}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>{formulaModal.editing ? "Edit Formula" : "New Formula"}</Text>
              <Pressable onPress={() => setFormulaModal({ open: false, editing: null })}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {error ? <Text style={styles.errorBox}>{error}</Text> : null}
            <Text style={styles.label}>Formula Name *</Text>
            <TextInput style={styles.input} value={fName} onChangeText={setFName} placeholder="Standard Maintenance V2" placeholderTextColor={theme.textMuted} />
            <Text style={styles.label}>Description</Text>
            <TextInput style={styles.input} value={fDesc} onChangeText={setFDesc} placeholder="Optional note" placeholderTextColor={theme.textMuted} />
            <Text style={styles.label}>Selected Keywords ({fKeys.size})</Text>
            <View style={styles.wrapRow}>
              {fields.map((fld) => {
                const active = fKeys.has(fld.key);
                return (
                  <Pressable
                    key={fld.key}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() =>
                      setFKeys((prev) => {
                        const next = new Set(prev);
                        if (next.has(fld.key)) next.delete(fld.key);
                        else next.add(fld.key);
                        return next;
                      })
                    }
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{fld.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.meta}>
              Note: Visual drag-and-drop node graph editing is available on the web app; existing nodes/edges are preserved when editing here.
            </Text>
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setFormulaModal({ open: false, editing: null })}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void saveFormula()}>
                <Text style={styles.saveText}>{saving ? "Saving…" : "Save"}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Custom Variable Modal */}
      <Modal visible={varModalOpen} transparent animationType="slide" onRequestClose={() => setVarModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Add Custom Key / Value</Text>
              <Pressable onPress={() => setVarModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {error ? <Text style={styles.errorBox}>{error}</Text> : null}
            <Text style={styles.label}>Key *</Text>
            <TextInput style={styles.input} value={vKey} onChangeText={setVKey} autoCapitalize="none" placeholder="e.g. gst_rate" placeholderTextColor={theme.textMuted} />
            <Text style={styles.label}>Label *</Text>
            <TextInput style={styles.input} value={vLabel} onChangeText={setVLabel} placeholder="e.g. GST Rate" placeholderTextColor={theme.textMuted} />
            <Text style={styles.label}>Value *</Text>
            <TextInput style={styles.input} value={vValue} onChangeText={setVValue} placeholder="e.g. 18" placeholderTextColor={theme.textMuted} />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setVarModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void saveVariable()}>
                <Text style={styles.saveText}>{saving ? "Saving…" : "Save"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Link & Schedule Modal */}
      <Modal visible={linkingFormula !== null} transparent animationType="slide" onRequestClose={() => setLinkingFormula(null)}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Link · {linkingFormula?.name}</Text>
              <Pressable onPress={() => setLinkingFormula(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {error ? <Text style={styles.errorBox}>{error}</Text> : null}

            <Text style={styles.label}>Scope</Text>
            <View style={styles.wrapRow}>
              {(["ALL", "BUILDING", "BLOCK", "FLAT_TYPE", "FLAT"] as const).map((s) => (
                <Pressable key={s} style={[styles.chip, scope === s && styles.chipActive]} onPress={() => setScope(s)}>
                  <Text style={[styles.chipText, scope === s && styles.chipTextActive]}>{s}</Text>
                </Pressable>
              ))}
            </View>

            {(scope === "BUILDING" || scope === "BLOCK") ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {buildings.map((b) => (
                  <Pressable key={b.id} style={[styles.chip, buildingId === b.id && styles.chipActive]} onPress={() => setBuildingId(b.id)}>
                    <Text style={[styles.chipText, buildingId === b.id && styles.chipTextActive]}>{b.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            {scope === "BLOCK" ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {blocks.filter((bl) => !buildingId || bl.building_id === buildingId).map((bl) => (
                  <Pressable key={bl.id} style={[styles.chip, blockId === bl.id && styles.chipActive]} onPress={() => setBlockId(bl.id)}>
                    <Text style={[styles.chipText, blockId === bl.id && styles.chipTextActive]}>{bl.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            {scope === "FLAT_TYPE" ? (
              <View style={styles.wrapRow}>
                {flatTypes.map((ft) => (
                  <Pressable key={ft} style={[styles.chip, flatType === ft && styles.chipActive]} onPress={() => setFlatType(ft)}>
                    <Text style={[styles.chipText, flatType === ft && styles.chipTextActive]}>{ft}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {scope === "FLAT" ? (
              <View style={styles.wrapRow}>
                {flats.slice(0, 40).map((fl) => {
                  const active = selectedFlatIds.has(fl.id);
                  return (
                    <Pressable
                      key={fl.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() =>
                        setSelectedFlatIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(fl.id)) next.delete(fl.id);
                          else next.add(fl.id);
                          return next;
                        })
                      }
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{fl.flat_number}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <Text style={styles.label}>Schedule</Text>
            <View style={styles.wrapRow}>
              {(["MONTHLY", "HALF_YEARLY", "SPECIFIC_DAY"] as const).map((d) => (
                <Pressable key={d} style={[styles.chip, durationType === d && styles.chipActive]} onPress={() => setDurationType(d)}>
                  <Text style={[styles.chipText, durationType === d && styles.chipTextActive]}>{d}</Text>
                </Pressable>
              ))}
            </View>
            {durationType === "SPECIFIC_DAY" ? (
              <TextInput style={styles.input} value={specificDate} onChangeText={setSpecificDate} placeholder="YYYY-MM-DD" />
            ) : (
              <TextInput style={styles.input} value={billingDay} onChangeText={setBillingDay} keyboardType="number-pad" placeholder="Day of month (1-28)" />
            )}

            <Pressable style={[styles.addBtn, { marginTop: 12 }]} disabled={saving} onPress={() => void createLink()}>
              <Text style={styles.addBtnText}>{saving ? "Saving…" : "Add Link & Schedule"}</Text>
            </Pressable>

            <Text style={styles.label}>Existing Links ({links.length})</Text>
            {links.map((lk) => (
              <View key={lk.id} style={styles.linkCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{lk.scope} · {lk.duration_type}</Text>
                  <Text style={styles.meta}>
                    {lk.building_name ?? lk.block_name ?? lk.flat_type ?? (lk.flat_numbers?.join(", ") || "All flats")}
                  </Text>
                </View>
                <Pressable style={styles.genBtn} disabled={saving} onPress={() => void generateFromLink(lk.id)}>
                  <Text style={styles.primarySmallText}>Generate</Text>
                </Pressable>
                <Pressable style={styles.iconBtn} onPress={() => void deleteLink(lk.id)}>
                  <Ionicons name="trash-outline" size={16} color={theme.danger} />
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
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
    segText: { fontSize: 11, fontWeight: "600", color: theme.textMuted },
    segTextActive: { color: theme.primaryForeground },
    addBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: theme.primary, borderRadius: 8, paddingVertical: 11, marginBottom: 12 },
    addBtnText: { fontSize: 13, fontWeight: "700", color: theme.primaryForeground },
    card: { backgroundColor: theme.surface, borderRadius: Math.max(10, theme.radius), borderWidth: 1, borderColor: theme.border, padding: 14, marginBottom: 10 },
    rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    cardTitle: { fontSize: 14, fontWeight: "700", color: theme.text },
    meta: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
    mono: { fontFamily: "monospace", fontSize: 11, color: theme.textMuted, marginTop: 2 },
    valText: { fontSize: 14, fontWeight: "700", color: theme.primary, fontFamily: "monospace" },
    actionsRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
    secondarySmall: { flex: 1, backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingVertical: 8, alignItems: "center" },
    secondarySmallText: { fontSize: 12, fontWeight: "600", color: theme.text },
    primarySmall: { flex: 1, backgroundColor: theme.primary, borderRadius: 8, paddingVertical: 8, alignItems: "center" },
    primarySmallText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    genBtn: { backgroundColor: theme.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
    iconBtn: { padding: 5 },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalScroll: { maxHeight: "90%" },
    modalCard: { backgroundColor: theme.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 34 },
    modalTitle: { fontSize: 17, fontWeight: "700", color: theme.text, flex: 1 },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
    input: { backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: theme.text },
    chipRow: { gap: 8, paddingVertical: 4 },
    wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 4 },
    chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface },
    chipActive: { borderColor: theme.primary, backgroundColor: theme.primarySubtle },
    chipText: { fontSize: 11, color: theme.textMuted },
    chipTextActive: { color: theme.primary, fontWeight: "700" },
    linkCard: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border },
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 8, borderRadius: 6, marginVertical: 6 },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, backgroundColor: theme.primary, alignItems: "center" },
    saveText: { fontSize: 14, fontWeight: "700", color: theme.primaryForeground },
  });
