import type { OccupancyKey } from "./types";

export const OCCUPANCY_COLORS: Record<OccupancyKey | "SELECTED", string> = {
  VACANT: "#22C55E", // Available / Vacant (emerald)
  RENTED: "#F59E0B", // Rented (amber)
  OWNER_OCCUPIED: "#3B82F6", // Occupied (royal blue)
  SELECTED: "#EC4899", // Selected highlight (vibrant pink)
};

export function getFlatColor(status: string, isSelected: boolean): string {
  if (isSelected) return OCCUPANCY_COLORS.SELECTED;
  if (status === "VACANT") return OCCUPANCY_COLORS.VACANT;
  if (status === "RENTED") return OCCUPANCY_COLORS.RENTED;
  if (status === "OWNER_OCCUPIED") return OCCUPANCY_COLORS.OWNER_OCCUPIED;
  return "#94A3B8";
}

export function getOccupancyLabel(status: string): string {
  switch (status) {
    case "VACANT":
      return "Available (Vacant)";
    case "RENTED":
      return "Rented";
    case "OWNER_OCCUPIED":
      return "Occupied (Owner)";
    default:
      return status.replace(/_/g, " ");
  }
}

export const TOWER_ACCENTS = [
  "#2563EB",
  "#0EA5E9",
  "#7C3AED",
  "#DB2777",
  "#059669",
  "#D97706",
];

export const FLOOR_HEIGHT = 2.6;
export const SLAB_THICKNESS = 0.28;
export const PODIUM_HEIGHT = 3.2;
