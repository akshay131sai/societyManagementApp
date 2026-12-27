export type ViewLevel = "complex" | "tower" | "floor" | "flat";

export type OccupancyKey = "VACANT" | "RENTED" | "OWNER_OCCUPIED";

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPose {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export interface ParkingSlotItem {
  id: string;
  slot_number: string;
  slot_type: string;
  level?: string | null;
  is_covered?: boolean;
  monthly_charge?: number | string | null;
  flat_id?: string | null;
  flat_number?: string | null;
}

export interface AmenityItem {
  id: string;
  name: string;
  location?: string | null;
  description?: string | null;
  opens_at?: string | null;
  closes_at?: string | null;
  capacity?: number | null;
  booking_charge?: number | string | null;
}

export interface ResidentSummaryItem {
  id: string;
  full_name: string;
  phone?: string | null;
  email?: string | null;
  resident_type: string;
  is_primary: boolean;
}

export interface FlatUnitModel {
  id: string;
  flatNumber: string;
  flatType: string | null;
  areaSqft: number;
  carpetAreaSqft: number | null;
  occupancyStatus: OccupancyKey | string;
  baseMaintenanceOverride: number | string | null;
  notes: string | null;
  residentCount: number;
  floorId: string;
  floorNumber: number;
  floorName: string;
  blockId: string | null;
  blockName: string | null;
  buildingId: string;
  buildingName: string;
  // Local 3D coordinates relative to floor center
  localX: number;
  localZ: number;
  width: number;
  depth: number;
  // World center of the unit
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface FloorModel {
  id: string;
  number: number;
  displayName: string;
  blockId: string;
  blockName: string | null;
  buildingId: string;
  yBase: number;
  height: number;
  flats: FlatUnitModel[];
  width: number;
  depth: number;
}

export interface TowerModel {
  id: string;
  name: string;
  code: string;
  description: string | null;
  totalFloorsReported: number;
  flatCount: number;
  blockCount: number;
  // World placement of tower base center
  x: number;
  z: number;
  rotationY: number;
  width: number;
  depth: number;
  podiumHeight: number;
  totalHeight: number;
  floors: FloorModel[];
  // Summary counts computed from real flats
  vacantCount: number;
  rentedCount: number;
  occupiedCount: number;
  accentColor: string;
}

export interface ComplexDataModel {
  towers: TowerModel[];
  flatsById: Map<string, FlatUnitModel>;
  parkingByFlatId: Map<string, ParkingSlotItem[]>;
  parkingByFlatNumber: Map<string, ParkingSlotItem[]>;
  amenities: AmenityItem[];
  siteRadius: number;
  totalFlats: number;
}

export interface FlatDetailApiResponse {
  id: string;
  flat_number: string;
  flat_type: string | null;
  area_sqft: number | string;
  carpet_area_sqft?: number | string | null;
  occupancy_status: string;
  base_maintenance_override?: number | string | null;
  notes?: string | null;
  floor_id: string;
  block_id: string;
  building_id: string;
  floor_number?: number | null;
  floor_name?: string | null;
  block_name?: string | null;
  building_name?: string | null;
  resident_count?: number;
  residents?: ResidentSummaryItem[];
}

export interface ProjectedLabel {
  id: string;
  text: string;
  subtext?: string;
  x: number;
  y: number;
  visible: boolean;
  kind: "tower" | "floor";
}
