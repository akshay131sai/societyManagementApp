export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
  code?: string;
  details?: unknown;
}

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  pages?: number;
}

export interface Principal {
  id: string;
  firebase_uid: string;
  email: string;
  display_name: string;
  is_super_admin: boolean;
  society_id: string | null;
  tenant_user_id: string | null;
  roles: string[];
  permissions: string[];
  flat_ids: string[];
}

export interface SocietyContext {
  id: string;
  name: string;
  slug: string;
  status: string;
  city: string;
  state: string;
  timezone: string;
  total_flats: number;
}

export interface SubscriptionContext {
  status: string;
  plan_name: string | null;
  start_date: string;
  end_date: string;
  days_remaining: number;
  is_trial: boolean;
}

export interface ThemeSettings {
  theme_mode: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  sidebar_color: string;
  border_radius: number;
  logo_url: string | null;
  society_name: string | null;
}

export interface NavItem {
  key: string;
  label: string;
  icon: string;
  path: string;
  permission?: string | null;
  badge?: number | string | null;
}

export interface MeResponse {
  principal: Principal;
  society: SocietyContext | null;
  subscription: SubscriptionContext | null;
  theme: ThemeSettings | null;
  navigation?: NavItem[];
  auth_provider: string;
  server_time: string;
}

export interface SocietyDashboard {
  total_users: number;
  active_users: number;
  total_flats: number;
  total_buildings: number;
  users_by_role?: Record<string, number>;
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  is_system?: boolean;
  permission_count?: number;
  permissions?: string[];
}

export interface TenantUser {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  is_active: boolean;
  roles: string[];
  last_login_at?: string | null;
  created_at?: string;
}

export interface StructureSummary {
  buildings: number;
  blocks: number;
  floors: number;
  flats: number;
  occupied_flats?: number;
  vacant_flats?: number;
}

export interface Building {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  total_floors?: number | null;
  is_active?: boolean;
}

export interface Block {
  id: string;
  building_id: string;
  name: string;
  code?: string | null;
  is_active?: boolean;
}

export interface Floor {
  id: string;
  block_id: string;
  number: number;
  name?: string | null;
  display_name?: string;
}

export interface Flat {
  id: string;
  building_id: string;
  block_id: string | null;
  floor_id: string;
  flat_number: string;
  flat_type: string | null;
  area_sqft: number | string;
  carpet_area_sqft?: number | string | null;
  occupancy_status: "OWNER_OCCUPIED" | "RENTED" | "VACANT" | string;
  base_maintenance_override?: number | string | null;
  is_active?: boolean;
}

export type SlotType = "FOUR_WHEELER" | "TWO_WHEELER" | "VISITOR" | "HANDICAPPED";

export interface ParkingSlot {
  id: string;
  slot_number: string;
  slot_type: SlotType | string;
  level?: string | null;
  is_covered?: boolean;
  monthly_charge: number | string;
  flat_id?: string | null;
  flat_number?: string | null;
  building_name?: string | null;
}

export interface ParkingSummary {
  total: number;
  allotted: number;
  available: number;
}

export type VehicleType = "FOUR_WHEELER" | "TWO_WHEELER" | "BICYCLE" | "OTHER";

export interface Vehicle {
  id: string;
  flat_id: string;
  flat_number?: string | null;
  registration_number: string;
  vehicle_type: VehicleType | string;
  make?: string | null;
  model?: string | null;
  color?: string | null;
  parking_slot_id?: string | null;
  parking_slot_number?: string | null;
  is_active?: boolean;
  created_at?: string;
}

export type PetType = "DOG" | "CAT" | "BIRD" | "OTHER";

export interface Pet {
  id: string;
  flat_id: string;
  flat_number?: string | null;
  name: string;
  pet_type: PetType | string;
  breed?: string | null;
  registration_number?: string | null;
  vaccination_expiry?: string | null;
  vaccination_due?: boolean;
  monthly_fee?: number | string;
  is_active?: boolean;
  created_at?: string;
}

export interface Complaint {
  id: string;
  ticket_number: string;
  flat_id?: string | null;
  flat_number?: string | null;
  raised_by_name?: string | null;
  title: string;
  description?: string | null;
  category: string;
  priority: string;
  status: string;
  location?: string | null;
  assignee_name?: string | null;
  is_overdue?: boolean;
  comment_count?: number;
  rating?: number | null;
  resolution_notes?: string | null;
  created_at?: string;
}

export interface ComplaintSummary {
  total: number;
  open: number;
  overdue: number;
  unassigned: number;
}

export interface WorkTask {
  id: string;
  department: "MAINTENANCE" | "HOUSEKEEPING" | string;
  schedule_title?: string | null;
  title: string;
  description?: string | null;
  area?: string | null;
  building_name?: string | null;
  status: string;
  priority: string;
  assignee_name?: string | null;
  due_on?: string | null;
  is_overdue?: boolean;
  completion_notes?: string | null;
  actual_cost?: number | string | null;
  vendor_name?: string | null;
  allowed_transitions?: string[];
  created_at?: string;
}

export interface WorkSchedule {
  id: string;
  department: string;
  title: string;
  description?: string | null;
  area?: string | null;
  recurrence?: string;
  is_active?: boolean;
}

export interface WorkSummary {
  department: string;
  total: number;
  pending: number;
  in_progress: number;
  overdue: number;
  awaiting_verification: number;
  active_schedules: number;
}
