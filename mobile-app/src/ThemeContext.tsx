import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";

import { getApiBaseUrl } from "./services/api";
import type { ThemeSettings } from "./types";

export interface ResolvedTheme {
  mode: "light" | "dark" | "system";
  isDark: boolean;
  primary: string;
  primaryForeground: string;
  primarySubtle: string;
  secondary: string;
  secondaryForeground: string;
  accent: string;
  accentForeground: string;
  sidebar: string;
  sidebarForeground: string;
  sidebarActiveBg: string;
  sidebarBorder: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  success: string;
  successSubtle: string;
  warning: string;
  warningSubtle: string;
  danger: string;
  dangerSubtle: string;
  info: string;
  infoSubtle: string;
  purple: string;
  purpleSubtle: string;
  radius: number;
  logoUrl: string | null;
  societyName: string | null;
}

interface ThemeContextValue {
  rawTheme: ThemeSettings | null;
  theme: ResolvedTheme;
  setThemeFromApi: (next: Partial<ThemeSettings> | null) => void;
}

const DEFAULT_RAW: ThemeSettings = {
  theme_mode: "light",
  primary_color: "#2563EB",
  secondary_color: "#0EA5E9",
  accent_color: "#8B5CF6",
  sidebar_color: "#101828",
  border_radius: 14,
  logo_url: null,
  society_name: null,
};

function isValidHex(hex?: string | null): hex is string {
  return Boolean(hex && /^#[0-9A-Fa-f]{6}$/.test(hex));
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function srgbToLinear(v: number): number {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function readableForeground(bg: string): string {
  return contrastRatio(bg, "#FFFFFF") >= contrastRatio(bg, "#101828")
    ? "#FFFFFF"
    : "#101828";
}

function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolveLogoUrl(raw?: string | null): string | null {
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  const origin = getApiBaseUrl().replace(/\/api\/v1\/?$/i, "");
  return `${origin}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

export function resolveTheme(
  raw: Partial<ThemeSettings> | null | undefined,
  systemScheme: "light" | "dark" | null | undefined,
): ResolvedTheme {
  const mode =
    raw?.theme_mode === "dark" || raw?.theme_mode === "light" || raw?.theme_mode === "system"
      ? raw.theme_mode
      : "light";
  const isDark = mode === "system" ? systemScheme === "dark" : mode === "dark";

  const primary = isValidHex(raw?.primary_color) ? raw!.primary_color : DEFAULT_RAW.primary_color;
  const secondary = isValidHex(raw?.secondary_color)
    ? raw!.secondary_color
    : DEFAULT_RAW.secondary_color;
  const accent = isValidHex(raw?.accent_color) ? raw!.accent_color : DEFAULT_RAW.accent_color;
  const sidebar = isValidHex(raw?.sidebar_color)
    ? raw!.sidebar_color
    : isDark
      ? "#080B12"
      : DEFAULT_RAW.sidebar_color;

  const sidebarFg = readableForeground(sidebar);
  const sidebarIsDark = sidebarFg === "#FFFFFF";

  const radius =
    typeof raw?.border_radius === "number" && raw.border_radius >= 0 && raw.border_radius <= 32
      ? raw.border_radius
      : DEFAULT_RAW.border_radius;

  return {
    mode,
    isDark,
    primary,
    primaryForeground: readableForeground(primary),
    primarySubtle: hexWithAlpha(primary, isDark ? 0.22 : 0.12),
    secondary,
    secondaryForeground: readableForeground(secondary),
    accent,
    accentForeground: readableForeground(accent),
    sidebar,
    sidebarForeground: sidebarIsDark ? "#E8EAED" : "#1E293B",
    sidebarActiveBg: hexWithAlpha(primary, sidebarIsDark ? 0.22 : 0.12),
    sidebarBorder: sidebarIsDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.10)",
    background: isDark ? "#0B0F19" : "#F4F6F9",
    surface: isDark ? "#131826" : "#FFFFFF",
    surfaceAlt: isDark ? "#1A2032" : "#F8FAFC",
    border: isDark ? "#232A3B" : "#E2E8F0",
    text: isDark ? "#F2F4F7" : "#0F172A",
    textMuted: isDark ? "#98A2B3" : "#64748B",
    success: isDark ? "#34D399" : "#16A34A",
    successSubtle: isDark ? "#052E23" : "#DCFCE7",
    warning: isDark ? "#FBBF24" : "#D97706",
    warningSubtle: isDark ? "#2E1E05" : "#FEF3C7",
    danger: isDark ? "#F87171" : "#DC2626",
    dangerSubtle: isDark ? "#2E1010" : "#FEE2E2",
    info: isDark ? "#38BDF8" : "#0284C7",
    infoSubtle: isDark ? "#05233A" : "#E0F2FE",
    purple: isDark ? "#A78BFA" : "#7C3AED",
    purpleSubtle: isDark ? "#22163D" : "#F3E8FF",
    radius,
    logoUrl: resolveLogoUrl(raw?.logo_url),
    societyName: raw?.society_name ?? null,
  };
}

export function occupancyMetaThemed(
  status: string,
  theme: ResolvedTheme,
): { label: string; bg: string; color: string } {
  switch (status) {
    case "OWNER_OCCUPIED":
      return { label: "Owner Occupied", bg: theme.successSubtle, color: theme.success };
    case "RENTED":
      return { label: "Rented", bg: theme.infoSubtle, color: theme.info };
    case "VACANT":
    default:
      return { label: "Vacant", bg: theme.warningSubtle, color: theme.warning };
  }
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function AppThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme?: ThemeSettings | null;
  children: React.ReactNode;
}) {
  const systemScheme = useColorScheme();
  const [rawTheme, setRawTheme] = useState<ThemeSettings | null>(initialTheme ?? null);

  useEffect(() => {
    setRawTheme(initialTheme ?? null);
  }, [initialTheme]);

  const setThemeFromApi = useCallback((next: Partial<ThemeSettings> | null) => {
    if (!next) {
      setRawTheme(null);
      return;
    }
    setRawTheme((prev) => ({
      ...DEFAULT_RAW,
      ...(prev ?? {}),
      ...next,
    }));
  }, []);

  const theme = useMemo(() => resolveTheme(rawTheme, systemScheme), [rawTheme, systemScheme]);
  const value = useMemo(
    () => ({ rawTheme, theme, setThemeFromApi }),
    [rawTheme, theme, setThemeFromApi],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      rawTheme: DEFAULT_RAW,
      theme: resolveTheme(DEFAULT_RAW, "light"),
      setThemeFromApi: () => undefined,
    };
  }
  return ctx;
}
