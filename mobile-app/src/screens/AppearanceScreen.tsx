import React, { useCallback, useEffect, useState } from "react";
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
import { useAppTheme } from "../ThemeContext";
import type { ThemeSettings } from "../types";

const MODES = ["light", "dark", "system"] as const;
const PRIMARY_SWATCHES = ["#1A73E8", "#DB2777", "#4F46E5", "#15803D", "#EA580C", "#7C3AED"];
const SIDEBAR_SWATCHES = ["#101828", "#0F172A", "#1E1B4B", "#14532D", "#4A044E", "#FFFFFF"];

export function AppearanceScreen() {
  const { theme: appTheme, setThemeFromApi } = useAppTheme();
  const [form, setForm] = useState<ThemeSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<ThemeSettings>("/theme");
      setForm(data);
      setThemeFromApi(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load appearance settings.");
    } finally {
      setLoading(false);
    }
  }, [setThemeFromApi]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateLocal = (patch: Partial<ThemeSettings>) => {
    if (!form) return;
    const next = { ...form, ...patch };
    setForm(next);
    // Instant live preview across the entire mobile shell!
    setThemeFromApi(next);
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const updated = await api.put<ThemeSettings>("/theme", {
        theme_mode: form.theme_mode,
        primary_color: form.primary_color,
        secondary_color: form.secondary_color,
        accent_color: form.accent_color,
        sidebar_color: form.sidebar_color,
        border_radius: Number(form.border_radius) || 12,
      });
      setForm(updated);
      setThemeFromApi(updated);
      toastSuccess("Saved", "Appearance updated across web and mobile.");
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not save theme.");
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setSaving(true);
    try {
      const updated = await api.post<ThemeSettings>("/theme/reset", {});
      setForm(updated);
      setThemeFromApi(updated);
      toastSuccess("Reset", "Theme restored to defaults.");
    } catch (e) {
      toastError("Error", e instanceof ApiError ? e.message : "Could not reset theme.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: appTheme.background }]}>
        <ActivityIndicator size="large" color={appTheme.primary} />
      </View>
    );
  }

  if (error || !form) {
    return (
      <View style={[styles.center, { backgroundColor: appTheme.background, padding: 24 }]}>
        <Text style={{ color: appTheme.danger, fontSize: 14, textAlign: "center" }}>
          {error ?? "Could not load appearance settings."}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: appTheme.background }]}
      contentContainerStyle={{ padding: 14, paddingBottom: 36 }}
    >
      {/* Live preview */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: appTheme.surface,
            borderColor: appTheme.border,
            borderRadius: appTheme.radius,
          },
        ]}
      >
        <Text style={[styles.cardTitle, { color: appTheme.text }]}>Live preview</Text>
        <Text style={[styles.previewSub, { color: appTheme.textMuted }]}>
          Changes apply instantly to the header, drawer, and controls.
        </Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          <View
            style={[
              styles.previewBadge,
              { backgroundColor: appTheme.primarySubtle, borderRadius: appTheme.radius },
            ]}
          >
            <Text style={{ color: appTheme.primary, fontWeight: "700", fontSize: 12 }}>
              Primary Accent
            </Text>
          </View>
          <View
            style={[
              styles.previewBadge,
              { backgroundColor: appTheme.sidebar, borderRadius: appTheme.radius },
            ]}
          >
            <Text style={{ color: appTheme.sidebarForeground, fontWeight: "700", fontSize: 12 }}>
              Drawer Color
            </Text>
          </View>
        </View>
      </View>

      {/* Theme Mode */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: appTheme.surface,
            borderColor: appTheme.border,
            borderRadius: appTheme.radius,
          },
        ]}
      >
        <Text style={[styles.cardTitle, { color: appTheme.text }]}>Theme mode</Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
          {MODES.map((m) => {
            const active = form.theme_mode === m;
            return (
              <Pressable
                key={m}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? appTheme.primary : appTheme.surfaceAlt,
                    borderColor: active ? appTheme.primary : appTheme.border,
                    borderRadius: Math.max(8, appTheme.radius - 4),
                  },
                ]}
                onPress={() => updateLocal({ theme_mode: m })}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? appTheme.primaryForeground : appTheme.textMuted },
                  ]}
                >
                  {m[0].toUpperCase() + m.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Primary Color */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: appTheme.surface,
            borderColor: appTheme.border,
            borderRadius: appTheme.radius,
          },
        ]}
      >
        <Text style={[styles.cardTitle, { color: appTheme.text }]}>Primary color</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
          {PRIMARY_SWATCHES.map((hex) => (
            <Pressable
              key={hex}
              onPress={() => updateLocal({ primary_color: hex })}
              style={[
                styles.swatch,
                { backgroundColor: hex },
                form.primary_color.toUpperCase() === hex && {
                  borderWidth: 3,
                  borderColor: appTheme.text,
                },
              ]}
            />
          ))}
        </View>
        <TextInput
          style={[
            styles.input,
            {
              marginTop: 12,
              backgroundColor: appTheme.surfaceAlt,
              borderColor: appTheme.border,
              color: appTheme.text,
              borderRadius: Math.max(8, appTheme.radius - 4),
            },
          ]}
          value={form.primary_color}
          onChangeText={(t) => updateLocal({ primary_color: t })}
          autoCapitalize="characters"
        />
      </View>

      {/* Sidebar / Drawer Color */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: appTheme.surface,
            borderColor: appTheme.border,
            borderRadius: appTheme.radius,
          },
        ]}
      >
        <Text style={[styles.cardTitle, { color: appTheme.text }]}>Drawer / sidebar color</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 }}>
          {SIDEBAR_SWATCHES.map((hex) => (
            <Pressable
              key={hex}
              onPress={() => updateLocal({ sidebar_color: hex })}
              style={[
                styles.swatch,
                { backgroundColor: hex, borderWidth: 1, borderColor: appTheme.border },
                form.sidebar_color.toUpperCase() === hex && {
                  borderWidth: 3,
                  borderColor: appTheme.primary,
                },
              ]}
            />
          ))}
        </View>
        <TextInput
          style={[
            styles.input,
            {
              marginTop: 12,
              backgroundColor: appTheme.surfaceAlt,
              borderColor: appTheme.border,
              color: appTheme.text,
              borderRadius: Math.max(8, appTheme.radius - 4),
            },
          ]}
          value={form.sidebar_color}
          onChangeText={(t) => updateLocal({ sidebar_color: t })}
          autoCapitalize="characters"
        />
      </View>

      {/* Corner Radius */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: appTheme.surface,
            borderColor: appTheme.border,
            borderRadius: appTheme.radius,
          },
        ]}
      >
        <Text style={[styles.cardTitle, { color: appTheme.text }]}>Corner radius (px)</Text>
        <TextInput
          style={[
            styles.input,
            {
              marginTop: 8,
              backgroundColor: appTheme.surfaceAlt,
              borderColor: appTheme.border,
              color: appTheme.text,
              borderRadius: Math.max(8, appTheme.radius - 4),
            },
          ]}
          value={String(form.border_radius)}
          keyboardType="number-pad"
          onChangeText={(t) => updateLocal({ border_radius: Number(t) || 0 })}
        />
      </View>

      <View style={styles.btnRow}>
        <Pressable
          style={[
            styles.resetBtn,
            {
              backgroundColor: appTheme.surface,
              borderColor: appTheme.border,
              borderRadius: Math.max(8, appTheme.radius - 2),
            },
          ]}
          disabled={saving}
          onPress={() => void reset()}
        >
          <Text style={[styles.resetText, { color: appTheme.text }]}>Reset default</Text>
        </Pressable>
        <Pressable
          style={[
            styles.saveBtn,
            {
              backgroundColor: appTheme.primary,
              borderRadius: Math.max(8, appTheme.radius - 2),
            },
          ]}
          disabled={saving}
          onPress={() => void save()}
        >
          {saving ? (
            <ActivityIndicator color={appTheme.primaryForeground} size="small" />
          ) : (
            <Text style={[styles.saveText, { color: appTheme.primaryForeground }]}>
              Save changes
            </Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  card: { borderWidth: 1, padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  previewSub: { fontSize: 12, marginTop: 2 },
  previewBadge: { paddingHorizontal: 12, paddingVertical: 7 },
  chip: { flex: 1, paddingVertical: 10, borderWidth: 1, alignItems: "center" },
  chipText: { fontSize: 13, fontWeight: "600" },
  swatch: { width: 38, height: 38, borderRadius: 19 },
  input: { height: 44, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  resetBtn: { flex: 1, height: 46, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  resetText: { fontSize: 14, fontWeight: "600" },
  saveBtn: { flex: 1, height: 46, alignItems: "center", justifyContent: "center" },
  saveText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
});
