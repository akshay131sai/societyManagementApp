export const COLORS = {
  background: "#F4F6F9",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FAFC",
  border: "#E2E8F0",
  text: "#0F172A",
  textMuted: "#64748B",
  primary: "#2563EB",
  primarySubtle: "#EFF6FF",
  success: "#16A34A",
  successSubtle: "#DCFCE7",
  warning: "#D97706",
  warningSubtle: "#FEF3C7",
  danger: "#DC2626",
  dangerSubtle: "#FEE2E2",
  info: "#0284C7",
  infoSubtle: "#E0F2FE",
  purple: "#7C3AED",
  purpleSubtle: "#F3E8FF",
};

export const ROLE_LABELS: Record<string, string> = {
  SOCIETY_ADMIN: "Society Admin",
  FLAT_OWNER: "Flat Owner",
  MAINTENANCE_ADMIN: "Maintenance Admin",
  MAINTENANCE: "Maintenance Staff",
  HOUSEKEEPER_ADMIN: "Housekeeping Admin",
  HOUSEKEEPER: "Housekeeping Staff",
  SECURITY_ADMIN: "Security Admin",
  SECURITY: "Security Guard",
};

export function formatRole(code: string): string {
  return ROLE_LABELS[code] ?? code.replace(/_/g, " ");
}

export function occupancyMeta(status: string): { label: string; bg: string; color: string } {
  switch (status) {
    case "OWNER_OCCUPIED":
      return { label: "Owner Occupied", bg: COLORS.successSubtle, color: COLORS.success };
    case "RENTED":
      return { label: "Rented", bg: COLORS.infoSubtle, color: COLORS.info };
    case "VACANT":
    default:
      return { label: "Vacant", bg: COLORS.warningSubtle, color: COLORS.warning };
  }
}
