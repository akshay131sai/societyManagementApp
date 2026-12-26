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
