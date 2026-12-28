import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { toastError, toastSuccess } from "../services/toast";
import { ApiError, api } from "../services/api";
import { useAppTheme, type ResolvedTheme } from "../ThemeContext";

interface SettingsData {
  society_name: string;
  registration_number?: string | null;
  address_line1?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  financial_year_start_month: number;
  bill_due_days: number;
  late_fee_percent: string | number;
  late_fee_grace_days: number;
}

export function SettingsScreen() {
  const { theme } = useAppTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [form, setForm] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setForm(await api.get<SettingsData>("/society/settings"));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const updated = await api.put<SettingsData>("/society/settings", {
        society_name: form.society_name,
        registration_number: form.registration_number || null,
        address_line1: form.address_line1 || null,
        city: form.city || null,
        state: form.state || null,
        pincode: form.pincode || null,
        contact_email: form.contact_email || null,
        contact_phone: form.contact_phone || null,
        financial_year_start_month: Number(form.financial_year_start_month) || 4,
        bill_due_days: Number(form.bill_due_days) || 15,
        late_fee_percent: String(form.late_fee_percent ?? "0"),
        late_fee_grace_days: Number(form.late_fee_grace_days) || 0,
      });
      setForm(updated);
      toastSuccess("Saved", "Society settings updated.");
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (error || !form) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error ?? "Could not load settings."}</Text>
      </View>
    );
  }

  const field = (
    label: string,
    key: keyof SettingsData,
    opts?: { keyboard?: "numeric" | "email-address" | "phone-pad" },
  ) => (
    <View style={{ marginBottom: 10 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={String(form[key] ?? "")}
        placeholderTextColor={theme.textMuted}
        keyboardType={opts?.keyboard ?? "default"}
        onChangeText={(val) => setForm({ ...form, [key]: val })}
      />
    </View>
  );

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ padding: 14, paddingBottom: 36 }}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Society details</Text>
        {field("Society name", "society_name")}
        {field("Registration number", "registration_number")}
        {field("Address", "address_line1")}
        {field("City", "city")}
        {field("State", "state")}
        {field("PIN code", "pincode", { keyboard: "numeric" })}
        {field("Office email", "contact_email", { keyboard: "email-address" })}
        {field("Office phone", "contact_phone", { keyboard: "phone-pad" })}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Billing defaults</Text>
        {field("FY start month (1–12)", "financial_year_start_month", { keyboard: "numeric" })}
        {field("Bill due days", "bill_due_days", { keyboard: "numeric" })}
        {field("Late fee (%)", "late_fee_percent", { keyboard: "numeric" })}
        {field("Grace days", "late_fee_grace_days", { keyboard: "numeric" })}
      </View>

      <Pressable style={styles.saveBtn} disabled={saving} onPress={() => void save()}>
        {saving ? (
          <ActivityIndicator color={theme.primaryForeground} size="small" />
        ) : (
          <Text style={styles.saveText}>Save settings</Text>
        )}
      </Pressable>
    </ScrollView>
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
    errorText: {
      color: theme.danger,
      fontSize: 14,
      textAlign: "center",
      paddingHorizontal: 24,
    },
    card: {
      backgroundColor: theme.surface,
      borderRadius: Math.max(10, theme.radius),
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 12,
    },
    cardTitle: { fontSize: 15, fontWeight: "700", color: theme.text, marginBottom: 10 },
    label: { fontSize: 12, fontWeight: "600", color: theme.textMuted, marginBottom: 4 },
    input: {
      height: 44,
      borderRadius: Math.max(8, theme.radius - 2),
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 12,
      fontSize: 14,
      color: theme.text,
      backgroundColor: theme.surfaceAlt,
    },
    saveBtn: {
      height: 48,
      borderRadius: Math.max(8, theme.radius - 2),
      backgroundColor: theme.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    saveText: { fontSize: 15, fontWeight: "700", color: theme.primaryForeground },
  });
