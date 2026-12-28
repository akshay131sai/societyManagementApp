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

import { toastError, toastSuccess } from "../services/toast";
import { api, ApiError } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type {
  BaseRate,
  BillTemplate,
  BillTemplateDetail,
  BillingRun,
  FieldSpec,
  Flat,
  LineItemSpec,
  Page,
  PeriodOption,
  PreviewResult,
} from "../types";
import { readBaseRates } from "./BillingMasterScreen";
import { showConfirm } from "../services/confirm";

const FREQUENCIES: BillTemplate["frequency"][] = [
  "MONTHLY",
  "QUARTERLY",
  "HALF_YEARLY",
  "YEARLY",
  "ONE_TIME",
];

function money(val: string | number | null | undefined): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return `₹${val ?? "0.00"}`;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function BillBuilderScreen({
  onOpenBills,
  onOpenBillingMaster,
}: {
  onOpenBills?: () => void;
  onOpenBillingMaster?: () => void;
}) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [mode, setMode] = useState<"list" | "editor">("list");
  const [templates, setTemplates] = useState<BillTemplate[]>([]);
  const [fields, setFields] = useState<FieldSpec[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [baseRates, setBaseRates] = useState<BaseRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detail, setDetail] = useState<BillTemplateDetail | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [frequency, setFrequency] = useState<BillTemplate["frequency"]>("MONTHLY");
  const [baseMaintenance, setBaseMaintenance] = useState("0");
  const [versionNotes, setVersionNotes] = useState("");
  const [lineItems, setLineItems] = useState<LineItemSpec[]>([]);
  const [previewFlatId, setPreviewFlatId] = useState<string>("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  // Add charge modal
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [itemLabel, setItemLabel] = useState("");
  const [itemType, setItemType] = useState<"FIXED" | "MULTIPLY_FIELD" | "PERCENTAGE">("FIXED");
  const [itemValue, setItemValue] = useState("1000");
  const [itemField, setItemField] = useState("flat_area");
  const [itemCredit, setItemCredit] = useState(false);

  // Generate bills modal
  const [genTemplate, setGenTemplate] = useState<BillTemplate | null>(null);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [periodKey, setPeriodKey] = useState("");
  const [genBusy, setGenBusy] = useState(false);

  const loadList = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [tRes, fRes, flRes, rates] = await Promise.all([
        api.get<BillTemplate[]>("/bill-templates", { include_inactive: "true" }),
        api.get<FieldSpec[]>("/billing/fields").catch(() => []),
        api.get<Page<Flat>>("/flats", { limit: 100 }).catch(() => ({ items: [] } as unknown as Page<Flat>)),
        readBaseRates(),
      ]);
      setTemplates(Array.isArray(tRes) ? tRes : []);
      setFields(Array.isArray(fRes) ? fRes : []);
      const fItems = Array.isArray(flRes) ? flRes : flRes?.items ?? [];
      setFlats(fItems);
      setPreviewFlatId((cur) => cur || fItems[0]?.id || "");
      setBaseRates(rates);
    } catch {
      setTemplates([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const openNewTemplate = () => {
    setEditingId(null);
    setDetail(null);
    setName("");
    setDescription("");
    setFrequency("MONTHLY");
    setBaseMaintenance("0");
    setVersionNotes("");
    setLineItems([
      {
        code: "BASE_MAINTENANCE",
        label: "Base Maintenance",
        node: { type: "FIELD", field: "base_maintenance" },
        is_credit: false,
        sort_order: 0,
      },
    ]);
    setPreview(null);
    setEditorError(null);
    setMode("editor");
  };

  const openEditTemplate = async (t: BillTemplate) => {
    setEditorError(null);
    setLoading(true);
    try {
      const d = await api.get<BillTemplateDetail>(`/bill-templates/${t.id}`);
      const active =
        d.versions?.find((v) => v.is_active) ?? d.versions?.[0] ?? null;
      setEditingId(d.id);
      setDetail(d);
      setName(d.name);
      setDescription(d.description ?? "");
      setFrequency(d.frequency);
      setBaseMaintenance(String((active?.parameters as { base_maintenance?: unknown })?.base_maintenance ?? "0"));
      setLineItems(active?.formula?.line_items ?? []);
      setVersionNotes("");
      setPreview(null);
      setMode("editor");
    } catch (e) {
      toastError("Could not open template", e instanceof ApiError ? e.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  };

  const runPreview = async () => {
    if (lineItems.length === 0) return;
    setPreviewing(true);
    setEditorError(null);
    try {
      const res = await api.post<PreviewResult>("/billing/preview", {
        formula: { line_items: lineItems },
        parameters: { base_maintenance: baseMaintenance || "0" },
        flat_id: previewFlatId || null,
      });
      setPreview(res);
    } catch (e) {
      setEditorError(e instanceof ApiError ? e.message : "Preview failed.");
    } finally {
      setPreviewing(false);
    }
  };

  const addChargeItem = () => {
    const label = itemLabel.trim() || `Charge ${lineItems.length + 1}`;
    const code = label.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || `ITEM_${lineItems.length + 1}`;
    let node: LineItemSpec["node"];
    if (itemType === "FIXED") {
      node = { type: "VALUE", value: itemValue.trim() || "0" };
    } else if (itemType === "MULTIPLY_FIELD") {
      node = {
        type: "MULTIPLY",
        children: [
          { type: "FIELD", field: itemField },
          { type: "VALUE", value: itemValue.trim() || "1" },
        ],
      };
    } else {
      node = {
        type: "PERCENTAGE",
        children: [
          { type: "VALUE", value: itemValue.trim() || "0" },
          { type: "FIELD", field: itemField },
        ],
      };
    }
    setLineItems((prev) => [
      ...prev,
      { code, label, node, is_credit: itemCredit, sort_order: prev.length },
    ]);
    setItemLabel("");
    setAddItemOpen(false);
  };

  const saveTemplate = async () => {
    if (lineItems.length === 0) {
      setEditorError("Add at least one charge line item.");
      return;
    }
    if (!editingId && name.trim().length < 2) {
      setEditorError("Enter a template name (at least 2 characters).");
      return;
    }
    setSaving(true);
    setEditorError(null);
    const body = {
      formula: { line_items: lineItems },
      parameters: { base_maintenance: baseMaintenance || "0" },
    };
    try {
      if (editingId) {
        await api.post(`/bill-templates/${editingId}/versions`, {
          ...body,
          notes: versionNotes.trim() || "Updated in mobile Bill Builder",
          activate: true,
        });
      } else {
        await api.post("/bill-templates", {
          name: name.trim(),
          description: description.trim() || null,
          frequency,
          ...body,
        });
      }
      setMode("list");
      await loadList(true);
    } catch (e) {
      setEditorError(e instanceof ApiError ? e.message : "Could not save template.");
    } finally {
      setSaving(false);
    }
  };

  const deleteTemplate = (t: BillTemplate) => {
    showConfirm({
      title: `Delete "${t.name}"?`,
      message: "This removes the template.",
      confirmText: "Delete",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          try {
            await api.delete(`/bill-templates/${t.id}`);
            await loadList(true);
          } catch (e) {
            toastError("Could not delete", e instanceof ApiError ? e.message : "Request failed.");
          }
        })();
      },
    });
  };

  const openGenerate = async (t: BillTemplate) => {
    setGenTemplate(t);
    setPeriods([]);
    setPeriodKey("");
    try {
      const p = await api.get<PeriodOption[]>(`/billing/periods/${t.id}`);
      const list = Array.isArray(p) ? p : [];
      setPeriods(list);
      const next = list.filter((x) => !x.already_billed).slice(-1)[0] ?? list.slice(-1)[0];
      setPeriodKey(next?.key ?? "");
    } catch {
      setPeriods([]);
    }
  };

  const runGenerate = async () => {
    if (!genTemplate || !periodKey) return;
    setGenBusy(true);
    try {
      const run = await api.post<BillingRun>("/billing/runs", {
        template_id: genTemplate.id,
        period_key: periodKey,
      });
      setGenTemplate(null);
      toastSuccess(
        "Draft bills generated",
        `Created ${run.bills_generated} draft bill(s) for ${run.period_label}. Publish them in Bills.${
          onOpenBills ? " Tap to open Bills." : ""
        }`,
        onOpenBills ? { onPress: onOpenBills } : undefined,
      );
      await loadList(true);
    } catch (e) {
      toastError("Generation failed", e instanceof ApiError ? e.message : "Request failed.");
    } finally {
      setGenBusy(false);
    }
  };

  if (mode === "editor") {
    return (
      <View style={styles.flex}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
          <Pressable style={styles.backLink} onPress={() => setMode("list")}>
            <Ionicons name="arrow-back" size={16} color={theme.primary} />
            <Text style={styles.backLinkText}>Back to Templates</Text>
          </Pressable>

          {editorError ? <Text style={styles.errorBox}>{editorError}</Text> : null}

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Template Details</Text>
            <Text style={styles.label}>Name *</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              editable={!editingId}
              placeholder="Monthly Maintenance"
              placeholderTextColor={theme.textMuted}
            />
            {!editingId ? (
              <>
                <Text style={styles.label}>Frequency</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {FREQUENCIES.map((f) => (
                    <Pressable key={f} style={[styles.chip, frequency === f && styles.chipActive]} onPress={() => setFrequency(f)}>
                      <Text style={[styles.chipText, frequency === f && styles.chipTextActive]}>{f}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}

            <Text style={styles.label}>Base Maintenance Amount</Text>
            <TextInput
              style={styles.input}
              value={baseMaintenance}
              onChangeText={setBaseMaintenance}
              keyboardType="decimal-pad"
            />
            {baseRates.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chipRow, { marginTop: 8 }]}>
                {baseRates.map((r) => (
                  <Pressable key={r.id} style={styles.chip} onPress={() => setBaseMaintenance(r.amount)}>
                    <Text style={styles.chipText}>{r.name} (₹{r.amount})</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : onOpenBillingMaster ? (
              <Pressable onPress={onOpenBillingMaster} style={{ marginTop: 6 }}>
                <Text style={styles.inlineLink}>+ Define saved rates in Billing Master</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Charges ({lineItems.length})</Text>
              <Pressable style={styles.smallPrimary} onPress={() => setAddItemOpen(true)}>
                <Ionicons name="add" size={14} color={theme.primaryForeground} />
                <Text style={styles.smallPrimaryText}>Add Charge</Text>
              </Pressable>
            </View>
            {lineItems.map((item, idx) => (
              <View key={`${item.code}-${idx}`} style={styles.lineItemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {item.label} {item.is_credit ? "(Credit)" : ""}
                  </Text>
                  <Text style={styles.itemSub}>
                    {item.node.type}
                    {item.node.field ? ` · ${item.node.field}` : ""}
                    {item.node.value ? ` · ${item.node.value}` : ""}
                  </Text>
                </View>
                <Pressable onPress={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}>
                  <Ionicons name="trash-outline" size={17} color={theme.danger} />
                </Pressable>
              </View>
            ))}
          </View>

          {editingId && detail?.versions?.length ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Version History ({detail.versions.length})</Text>
              {detail.versions.slice(0, 5).map((v) => (
                <Text key={v.id} style={styles.meta}>
                  v{v.version_number} {v.is_active ? "(active)" : ""} · {v.notes || "No note"}
                </Text>
              ))}
              <Text style={styles.label}>New Version Note</Text>
              <TextInput style={styles.input} value={versionNotes} onChangeText={setVersionNotes} placeholder="What changed?" placeholderTextColor={theme.textMuted} />
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Live Preview</Text>
            {flats.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {flats.slice(0, 15).map((fl) => (
                  <Pressable key={fl.id} style={[styles.chip, previewFlatId === fl.id && styles.chipActive]} onPress={() => setPreviewFlatId(fl.id)}>
                    <Text style={[styles.chipText, previewFlatId === fl.id && styles.chipTextActive]}>{fl.flat_number}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <Pressable style={styles.previewBtn} disabled={previewing} onPress={() => void runPreview()}>
              <Text style={styles.previewBtnText}>{previewing ? "Calculating…" : "Run Preview"}</Text>
            </Pressable>
            {preview ? (
              <View style={{ marginTop: 10 }}>
                {preview.errors?.length ? (
                  <Text style={styles.errorBox}>{preview.errors.map((e) => e.message).join("\n")}</Text>
                ) : (
                  <>
                    {(preview.line_items ?? []).map((li, i) => (
                      <View key={i} style={styles.previewRow}>
                        <Text style={styles.meta}>{li.label}</Text>
                        <Text style={styles.bold}>{li.is_credit ? "−" : ""}{money(li.amount)}</Text>
                      </View>
                    ))}
                    <View style={[styles.previewRow, { borderBottomWidth: 0 }]}>
                      <Text style={styles.bold}>Total</Text>
                      <Text style={[styles.bold, { color: theme.primary }]}>{money(preview.total)}</Text>
                    </View>
                  </>
                )}
              </View>
            ) : null}
          </View>

          <Pressable style={[styles.saveBtn, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => void saveTemplate()}>
            <Text style={styles.saveText}>{saving ? "Saving…" : editingId ? "Save New Version" : "Create Template"}</Text>
          </Pressable>
        </ScrollView>

        <Modal visible={addItemOpen} transparent animationType="slide" onRequestClose={() => setAddItemOpen(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.modalTitle}>Add Charge</Text>
                <Pressable onPress={() => setAddItemOpen(false)}>
                  <Ionicons name="close" size={22} color={theme.textMuted} />
                </Pressable>
              </View>
              <Text style={styles.label}>Label *</Text>
              <TextInput style={styles.input} value={itemLabel} onChangeText={setItemLabel} placeholder="e.g. Sinking Fund" placeholderTextColor={theme.textMuted} />
              <Text style={styles.label}>Calculation Type</Text>
              <View style={styles.chipRowInline}>
                {[
                  { key: "FIXED", label: "Fixed" },
                  { key: "MULTIPLY_FIELD", label: "Rate × Field" },
                  { key: "PERCENTAGE", label: "% of Field" },
                ].map((t) => (
                  <Pressable
                    key={t.key}
                    style={[styles.chip, itemType === t.key && styles.chipActive]}
                    onPress={() => setItemType(t.key as typeof itemType)}
                  >
                    <Text style={[styles.chipText, itemType === t.key && styles.chipTextActive]}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>
              {itemType !== "FIXED" ? (
                <>
                  <Text style={styles.label}>Field</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {(fields.length > 0 ? fields.map((f) => f.key) : ["flat_area", "base_maintenance", "water_consumption", "electricity_units", "parking_slot_count"]).map((fk) => (
                      <Pressable key={fk} style={[styles.chip, itemField === fk && styles.chipActive]} onPress={() => setItemField(fk)}>
                        <Text style={[styles.chipText, itemField === fk && styles.chipTextActive]}>{fk}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              ) : null}
              <Text style={styles.label}>{itemType === "PERCENTAGE" ? "Percent (%)" : "Amount / Rate"}</Text>
              <TextInput style={styles.input} value={itemValue} onChangeText={setItemValue} keyboardType="decimal-pad" />
              <Pressable style={styles.creditToggle} onPress={() => setItemCredit((v) => !v)}>
                <Ionicons name={itemCredit ? "checkbox" : "square-outline"} size={19} color={theme.primary} />
                <Text style={styles.meta}>Subtract as credit / discount</Text>
              </Pressable>
              <View style={styles.modalActions}>
                <Pressable style={styles.cancelBtn} onPress={() => setAddItemOpen(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable style={[styles.saveBtn, { flex: 1 }]} onPress={addChargeItem}>
                  <Text style={styles.saveText}>Add</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadList(true)} colors={[theme.primary]} tintColor={theme.primary} />}
      >
        <Pressable style={styles.addBtn} onPress={openNewTemplate}>
          <Ionicons name="add" size={17} color={theme.primaryForeground} />
          <Text style={styles.addBtnText}>New Bill Template</Text>
        </Pressable>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 32 }} />
        ) : templates.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="calculator-outline" size={32} color={theme.textMuted} />
            <Text style={styles.emptyText}>No bill templates yet.</Text>
          </View>
        ) : (
          templates.map((t) => (
            <View key={t.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.templateTitle}>{t.name}</Text>
                  <Text style={styles.meta}>
                    {t.frequency} · {t.version_count} version(s) · {t.run_count} run(s)
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: t.is_active ? theme.successSubtle : theme.surfaceAlt }]}>
                  <Text style={[styles.badgeText, { color: t.is_active ? theme.success : theme.textMuted }]}>
                    {t.is_active ? "Active" : "Inactive"}
                  </Text>
                </View>
              </View>
              {t.description ? <Text style={[styles.meta, { marginTop: 6 }]}>{t.description}</Text> : null}
              <View style={styles.tplActions}>
                <Pressable style={styles.secondarySmall} onPress={() => void openEditTemplate(t)}>
                  <Text style={styles.secondarySmallText}>Edit Builder</Text>
                </Pressable>
                <Pressable style={styles.primarySmall} onPress={() => void openGenerate(t)}>
                  <Text style={styles.smallPrimaryText}>Generate Bills</Text>
                </Pressable>
                <Pressable style={styles.iconBtn} onPress={() => deleteTemplate(t)}>
                  <Ionicons name="trash-outline" size={17} color={theme.danger} />
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={genTemplate !== null} transparent animationType="slide" onRequestClose={() => setGenTemplate(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Generate Bills · {genTemplate?.name}</Text>
              <Pressable onPress={() => setGenTemplate(null)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.label}>Select Billing Period</Text>
            <View style={styles.wrapRow}>
              {periods.map((p) => (
                <Pressable
                  key={p.key}
                  disabled={p.already_billed}
                  style={[styles.chip, periodKey === p.key && styles.chipActive, p.already_billed && { opacity: 0.45 }]}
                  onPress={() => setPeriodKey(p.key)}
                >
                  <Text style={[styles.chipText, periodKey === p.key && styles.chipTextActive]}>
                    {p.label}{p.already_billed ? " (billed)" : ""}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setGenTemplate(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.saveBtn, { flex: 1 }, (!periodKey || genBusy) && { opacity: 0.6 }]} disabled={!periodKey || genBusy} onPress={() => void runGenerate()}>
                <Text style={styles.saveText}>{genBusy ? "Generating…" : "Generate Drafts"}</Text>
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
    content: { padding: 16, paddingBottom: 32 },
    addBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingVertical: 11,
      marginBottom: 14,
    },
    addBtnText: { fontSize: 13, fontWeight: "700", color: theme.primaryForeground },
    backLink: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
    backLinkText: { fontSize: 13, fontWeight: "600", color: theme.primary },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 12,
    },
    rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    templateTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
    sectionTitle: { fontSize: 13, fontWeight: "700", color: theme.text, marginBottom: 6 },
    meta: { fontSize: 12, color: theme.textMuted },
    bold: { fontSize: 13, fontWeight: "700", color: theme.text },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 10, fontWeight: "700" },
    tplActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
    secondarySmall: { flex: 1, backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.border, borderRadius: 8, paddingVertical: 8, alignItems: "center" },
    secondarySmallText: { fontSize: 12, fontWeight: "600", color: theme.text },
    primarySmall: { flex: 1, backgroundColor: theme.primary, borderRadius: 8, paddingVertical: 8, alignItems: "center" },
    smallPrimary: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: theme.primary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
    smallPrimaryText: { fontSize: 12, fontWeight: "700", color: theme.primaryForeground },
    iconBtn: { padding: 6 },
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
    inlineLink: { fontSize: 12, color: theme.primary, fontWeight: "600" },
    chipRow: { gap: 8, paddingVertical: 2 },
    chipRowInline: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 4 },
    wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
    chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface },
    chipActive: { borderColor: theme.primary, backgroundColor: theme.primarySubtle },
    chipText: { fontSize: 12, color: theme.textMuted },
    chipTextActive: { color: theme.primary, fontWeight: "700" },
    lineItemRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border },
    itemTitle: { fontSize: 13, fontWeight: "600", color: theme.text },
    itemSub: { fontSize: 11, color: theme.textMuted, fontFamily: "monospace" },
    previewBtn: { marginTop: 8, backgroundColor: theme.primarySubtle, borderRadius: 8, paddingVertical: 9, alignItems: "center" },
    previewBtnText: { fontSize: 13, fontWeight: "700", color: theme.primary },
    previewRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border },
    creditToggle: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 8, borderRadius: 6, marginBottom: 8 },
    empty: { alignItems: "center", paddingVertical: 48, gap: 8 },
    emptyText: { fontSize: 13, color: theme.textMuted },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalCard: { backgroundColor: theme.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 34 },
    modalTitle: { fontSize: 16, fontWeight: "700", color: theme.text, flex: 1 },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
    cancelText: { fontSize: 14, fontWeight: "600", color: theme.text },
    saveBtn: { paddingVertical: 12, borderRadius: 8, backgroundColor: theme.primary, alignItems: "center" },
    saveText: { fontSize: 14, fontWeight: "700", color: theme.primaryForeground },
  });
