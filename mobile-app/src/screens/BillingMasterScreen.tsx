import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAppTheme, type ResolvedTheme } from "../ThemeContext";
import type { BaseRate } from "../types";

export const BASE_RATES_STORAGE_KEY = "nf.billing.base_rates";

export async function readBaseRates(): Promise<BaseRate[]> {
  try {
    const raw = await AsyncStorage.getItem(BASE_RATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveBaseRates(rates: BaseRate[]): Promise<void> {
  await AsyncStorage.setItem(BASE_RATES_STORAGE_KEY, JSON.stringify(rates));
}

function formatINR(val: string | number): string {
  const n = Number(val);
  if (!Number.isFinite(n)) return `₹${val}`;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function BillingMasterScreen({ onOpenBillBuilder }: { onOpenBillBuilder?: () => void }) {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [rates, setRates] = useState<BaseRate[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRates(await readBaseRates());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openAdd = () => {
    setEditingId(null);
    setName("");
    setAmount("");
    setDescription("");
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (rate: BaseRate) => {
    setEditingId(rate.id);
    setName(rate.name);
    setAmount(rate.amount);
    setDescription(rate.description);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    const cleanedName = name.trim();
    const cleanedAmount = amount.trim();
    if (!cleanedName) {
      setError("Enter a name for this base price.");
      return;
    }
    if (!cleanedAmount || !/^\d+(\.\d{1,4})?$/.test(cleanedAmount)) {
      setError("Enter a valid non-negative amount (e.g. 3000 or 2.50).");
      return;
    }
    if (
      rates.some(
        (r) =>
          r.id !== editingId && r.name.trim().toLowerCase() === cleanedName.toLowerCase(),
      )
    ) {
      setError(`A base price named "${cleanedName}" already exists.`);
      return;
    }
    const next = editingId
      ? rates.map((r) =>
          r.id === editingId
            ? { ...r, name: cleanedName, amount: cleanedAmount, description: description.trim() }
            : r,
        )
      : [
          ...rates,
          {
            id: `rate-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: cleanedName,
            amount: cleanedAmount,
            description: description.trim(),
          },
        ];
    setRates(next);
    await saveBaseRates(next);
    setModalOpen(false);
  };

  const confirmDelete = (rate: BaseRate) => {
    Alert.alert(
      `Delete "${rate.name}"?`,
      "Existing bill templates keep the amount already saved on them.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void (async () => {
              const next = rates.filter((r) => r.id !== rate.id);
              setRates(next);
              await saveBaseRates(next);
            })();
          },
        },
      ],
    );
  };

  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>
          Define named base prices once and pick them inside the Bill Builder.
        </Text>

        <View style={styles.actionRow}>
          <Pressable style={styles.primaryBtn} onPress={openAdd}>
            <Ionicons name="add" size={16} color={theme.primaryForeground} />
            <Text style={styles.primaryBtnText}>Add Base Price</Text>
          </Pressable>
          {onOpenBillBuilder ? (
            <Pressable style={styles.secondaryBtn} onPress={onOpenBillBuilder}>
              <Ionicons name="calculator-outline" size={15} color={theme.primary} />
              <Text style={styles.secondaryBtnText}>Bill Builder</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.sectionHeading}>Saved Base Prices ({rates.length})</Text>

        {rates.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="pricetag-outline" size={30} color={theme.textMuted} />
            <Text style={styles.emptyTitle}>No base prices yet</Text>
            <Text style={styles.emptyDesc}>
              Add a standard maintenance rate or per-flat-type base price to use in Bill Builder.
            </Text>
          </View>
        ) : (
          rates.map((r) => (
            <View key={r.id} style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{r.name}</Text>
                {r.description ? (
                  <Text style={styles.cardDesc}>{r.description}</Text>
                ) : null}
              </View>
              <Text style={styles.amount}>{formatINR(r.amount)}</Text>
              <Pressable style={styles.iconBtn} onPress={() => openEdit(r)}>
                <Ionicons name="create-outline" size={18} color={theme.textMuted} />
              </Pressable>
              <Pressable style={styles.iconBtn} onPress={() => confirmDelete(r)}>
                <Ionicons name="trash-outline" size={17} color={theme.danger} />
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingId ? "Edit Base Price" : "Add Base Price"}
              </Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </Pressable>
            </View>
            {error ? <Text style={styles.errorBox}>{error}</Text> : null}
            <Text style={styles.label}>Name *</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. 2BHK Base Maintenance"
              placeholderTextColor={theme.textMuted}
            />
            <Text style={styles.label}>Base Price *</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="3000"
              placeholderTextColor={theme.textMuted}
            />
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={styles.input}
              value={description}
              onChangeText={setDescription}
              placeholder="Optional note"
              placeholderTextColor={theme.textMuted}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.saveBtn} onPress={() => void handleSave()}>
                <Text style={styles.saveText}>{editingId ? "Save Changes" : "Add Rate"}</Text>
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
    subtitle: { fontSize: 13, color: theme.textMuted, marginBottom: 12 },
    actionRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
    primaryBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primary,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingVertical: 10,
    },
    primaryBtnText: { fontSize: 13, fontWeight: "700", color: theme.primaryForeground },
    secondaryBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.primarySubtle,
      borderRadius: Math.max(8, theme.radius - 4),
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    secondaryBtnText: { fontSize: 13, fontWeight: "700", color: theme.primary },
    sectionHeading: {
      fontSize: 12,
      fontWeight: "700",
      color: theme.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.6,
      marginBottom: 10,
    },
    emptyCard: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 28,
      alignItems: "center",
      gap: 6,
    },
    emptyTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
    emptyDesc: { fontSize: 12, color: theme.textMuted, textAlign: "center" },
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    cardTitle: { fontSize: 14, fontWeight: "700", color: theme.text },
    cardDesc: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
    amount: { fontSize: 14, fontWeight: "700", color: theme.primary },
    iconBtn: { padding: 4 },
    modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    modalCard: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 20,
      paddingBottom: 34,
    },
    modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
    modalTitle: { fontSize: 17, fontWeight: "700", color: theme.text },
    errorBox: { fontSize: 12, color: theme.danger, backgroundColor: theme.dangerSubtle, padding: 8, borderRadius: 6, marginBottom: 6 },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginTop: 10, marginBottom: 4 },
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
