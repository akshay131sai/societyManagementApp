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
  flat_numbers?: string[];
  phone?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  bio?: string | null;
  interests?: string[];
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
  building_name?: string | null;
  block_name?: string | null;
  floor_number?: number | null;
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

export interface ComplaintComment {
  id: string;
  author_id?: string | null;
  author_name: string;
  body: string;
  is_internal: boolean;
  is_system: boolean;
  created_at: string;
}

export interface Complaint {
  id: string;
  ticket_number: string;
  flat_id?: string | null;
  flat_number?: string | null;
  floor_number?: number | null;
  floor_name?: string | null;
  block_name?: string | null;
  building_name?: string | null;
  raised_by_name?: string | null;
  title: string;
  description?: string | null;
  category: string;
  priority: string;
  status: string;
  location?: string | null;
  photo_url?: string | null;
  assigned_to?: string | null;
  assignee_name?: string | null;
  is_overdue?: boolean;
  comment_count?: number;
  rating?: number | null;
  resolution_notes?: string | null;
  work_status?: "IN_PROGRESS" | "PENDING_APPROVAL" | "APPROVED" | string | null;
  work_notes?: string | null;
  work_started_at?: string | null;
  work_completed_at?: string | null;
  created_at?: string;
}

export interface ComplaintDetail extends Complaint {
  comments: ComplaintComment[];
  allowed_transitions: string[];
  can_start_work?: boolean;
  can_complete_work?: boolean;
  can_review_work?: boolean;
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

/* -------------------------------------------------------------------------- */
/* Billing & Utilities                                                        */
/* -------------------------------------------------------------------------- */

export interface BaseRate {
  id: string;
  name: string;
  amount: string;
  description: string;
}

export interface FormulaNode {
  type: string;
  label?: string | null;
  value?: string;
  text?: string;
  bool_value?: boolean;
  field?: string;
  children?: FormulaNode[];
  input?: FormulaNode;
  mode?: "PROGRESSIVE" | "FLAT";
  slabs?: { up_to: string | null; rate: string }[];
  decimal_places?: number;
}

export interface LineItemSpec {
  code: string;
  label: string;
  node: FormulaNode;
  is_credit?: boolean;
  quantity_field?: string | null;
  unit?: string | null;
  sort_order?: number;
}

export interface FormulaDefinition {
  root?: FormulaNode | null;
  line_items: LineItemSpec[];
}

export interface FieldSpec {
  key: string;
  label: string;
  kind: "MONEY" | "QUANTITY" | "COUNT" | "TEXT" | "BOOLEAN";
  unit: string | null;
  description: string;
  group: string;
}

export interface BillTemplate {
  id: string;
  name: string;
  description: string | null;
  frequency: "MONTHLY" | "QUARTERLY" | "HALF_YEARLY" | "YEARLY" | "ONE_TIME";
  is_active: boolean;
  active_version_id: string | null;
  version_count: number;
  run_count: number;
  created_at: string;
}

export interface TemplateVersion {
  id: string;
  template_id: string;
  version_number: number;
  formula: FormulaDefinition;
  parameters: Record<string, unknown>;
  notes: string | null;
  is_published: boolean;
  is_active: boolean;
  bill_count: number;
  created_at: string;
}

export interface BillTemplateDetail extends BillTemplate {
  versions: TemplateVersion[];
}

export interface PeriodOption {
  frequency: string;
  key: string;
  label: string;
  start: string;
  end: string;
  already_billed: boolean;
  run_id: string | null;
}

export interface PreviewLineItem {
  code: string;
  label: string;
  amount: string;
  is_credit: boolean;
  quantity: string | null;
  unit: string | null;
  rate: string | null;
  sort_order: number;
}

export interface PreviewResult {
  valid: boolean;
  errors: { code: string; message: string; path: string }[];
  flat: { id: string; flat_number: string; area_sqft?: string; flat_type?: string | null } | null;
  line_items: PreviewLineItem[];
  subtotal?: string;
  credits?: string;
  total: string;
  trace: {
    path: string;
    node_type: string;
    label: string | null;
    inputs: string[];
    result: string;
    detail: string | null;
  }[];
  inputs?: Record<string, string>;
  message?: string;
}

export interface BillingRun {
  id: string;
  template_id: string;
  template_name: string | null;
  template_version_id: string;
  version_number: number | null;
  frequency: string;
  period_key: string;
  period_label: string;
  period_start: string;
  period_end: string;
  due_date: string;
  status: string;
  total_flats: number;
  bills_generated: number;
  bills_failed: number;
  total_amount: string;
  published_at: string | null;
  created_at: string;
}

export interface BillingSummary {
  total_billed?: string;
  total_collected?: string;
  total_outstanding?: string;
  bills_count?: number;
  unpaid_count?: number;
  overdue_count?: number;
  paid_count?: number;
  partial_count?: number;
  [key: string]: unknown;
}

export interface BillLineItem {
  id?: string;
  sort_order: number;
  code: string;
  label: string;
  quantity: string | null;
  unit: string | null;
  rate: string | null;
  amount: string;
  is_credit: boolean;
}

export interface Bill {
  id: string;
  bill_number: string;
  billing_run_id: string;
  flat_id: string;
  flat_number: string | null;
  template_id: string;
  template_version_id: string;
  period_key: string;
  period_label: string;
  period_start: string;
  period_end: string;
  subtotal: string;
  penalty: string;
  discount: string;
  tax: string;
  total: string;
  amount_paid: string;
  balance_due: string;
  status: string;
  payment_status: string;
  issued_at: string | null;
  due_date: string;
}

export interface BillDetail extends Bill {
  line_items?: BillLineItem[];
}

export interface BillCalculation {
  bill_id?: string;
  formula?: FormulaDefinition;
  input_snapshot?: Record<string, unknown>;
  trace?: {
    path?: string;
    node_type?: string;
    label?: string | null;
    inputs?: string[];
    result?: string;
    detail?: string | null;
  }[];
  [key: string]: unknown;
}

export type PaymentMethod =
  | "CASH"
  | "CHEQUE"
  | "NEFT"
  | "UPI"
  | "CARD"
  | "NETBANKING"
  | "ADJUSTMENT";

export interface PaymentRecord {
  id: string;
  bill_id?: string | null;
  bill_number?: string | null;
  flat_id?: string | null;
  flat_number?: string | null;
  amount: string | number;
  method: PaymentMethod | string;
  reference_number?: string | null;
  status: string;
  paid_at?: string | null;
  created_at?: string;
}

export interface BillV2Item {
  key: string;
  label: string;
  value: unknown;
  numeric_value?: number | null;
}

export interface BillV2Record {
  id: string;
  bill_number: string;
  formula_id: string | null;
  formula_name: string;
  link_id: string | null;
  flat_id: string;
  flat_number: string;
  building_name: string | null;
  block_name: string | null;
  duration_type: string;
  billing_day: number | null;
  specific_date: string | null;
  period_label: string;
  due_date: string | null;
  items: BillV2Item[];
  input_snapshot: Record<string, unknown>;
  trace: string[];
  total: string | number;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface CustomVarV2 {
  id: string;
  key: string;
  label: string;
  value: string;
  created_at?: string;
}

export interface SavedFormulaV2 {
  id: string;
  name: string;
  description: string | null;
  selected_keys: string[];
  nodes: unknown[];
  edges: unknown[];
  return_preview?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
}

export interface FormulaLinkV2 {
  id: string;
  formula_id: string;
  scope: "ALL" | "BUILDING" | "BLOCK" | "FLAT_TYPE" | "FLAT";
  building_id: string | null;
  block_id: string | null;
  flat_type: string | null;
  flat_ids: string[];
  duration_type: "MONTHLY" | "HALF_YEARLY" | "SPECIFIC_DAY";
  billing_day: number | null;
  specific_date: string | null;
  is_active: boolean;
  building_name: string | null;
  block_name: string | null;
  flat_numbers: string[];
}

export interface UpcomingBillV2 {
  link_id: string;
  formula_id: string;
  formula_name: string;
  scope?: string;
  target_label?: string;
  duration_type: string;
  next_run_date?: string;
  billing_day?: number | null;
  specific_date?: string | null;
  flat_count?: number;
  [key: string]: unknown;
}

export type UtilityKind = "water" | "electricity";

export interface UtilityReading {
  id: string;
  flat_id: string;
  flat_number?: string | null;
  reading_date: string;
  previous_reading: string | number;
  current_reading: string | number;
  consumption: string | number;
  amount?: string | number | null;
  source?: string | null;
}

export interface PendingFlat {
  flat_id: string;
  flat_number: string;
  building_name?: string | null;
  last_reading?: string | number | null;
  last_reading_date?: string | null;
}

export interface ConsumptionTrendPoint {
  reading_date: string;
  label: string;
  consumption: string | number;
  current_reading?: string | number | null;
  amount?: string | number | null;
}

export interface ConsumptionStats {
  readings: number;
  average: string | number;
  highest: string | number;
  lowest: string | number;
  total: string | number;
}

export interface ConsumptionTrend {
  unit: "kL" | "kWh" | string;
  points: ConsumptionTrendPoint[];
  stats: ConsumptionStats;
  latest: string | number | null;
  previous: string | number | null;
  change_pct: string | number | null;
}

export interface SocietyConsumptionPoint {
  reading_date: string;
  label: string;
  total: string | number;
}

export interface FlatBulkResult {
  created: number;
  skipped: number;
  floors_created: number;
  dry_run: boolean;
  preview: string[];
  conflicts: string[];
}

export interface DashboardImportantItem {
  category: "VACCINATION" | "PET_VACCINATION" | "BILL" | string;
  title: string;
  subtitle: string;
  due_date: string | null;
  status: "OVERDUE" | "DUE_SOON" | "UPCOMING" | "COMPLETED" | string;
  link: string;
}

export interface DashboardVaccinationSummary {
  infants_count: number;
  total: number;
  completed: number;
  overdue: number;
  due_soon: number;
  upcoming: number;
}

export interface ResidentDashboardData {
  flats: {
    id: string;
    flat_number: string;
    building_name?: string | null;
    block_name?: string | null;
    floor_name?: string | null;
    area_sqft?: string | number;
  }[];
  outstanding: string | number;
  overdue_count: number;
  next_due: {
    id: string;
    bill_number: string;
    period_label: string;
    total_amount: string | number;
    amount_paid: string | number;
    balance: string | number;
    due_date: string;
    status: string;
    is_overdue: boolean;
    days_until_due: number;
  } | null;
  recent_bills: {
    id: string;
    bill_number: string;
    period_label: string;
    total_amount: string | number;
    status: string;
  }[];
  recent_payments: {
    id: string;
    amount: string | number;
    paid_on: string;
    method: string;
    bill_number?: string | null;
    reference?: string | null;
  }[];
  vehicles: number;
  parking_slots: number;
  pets: number;
  paid_this_year: string | number;
  residents_count?: number;
  family_members_count?: number;
  household_members_count?: number;
  active_roles?: string[];
  subscription_status?: string;
  subscription_plan_name?: string | null;
  subscription_days_remaining?: number;
  vaccination_summary?: DashboardVaccinationSummary;
  important_items?: DashboardImportantItem[];
}

export type FamilyRelationship =
  | "SPOUSE"
  | "FATHER"
  | "MOTHER"
  | "SON"
  | "DAUGHTER"
  | "BROTHER"
  | "SISTER"
  | "GRANDPARENT"
  | "GRANDCHILD"
  | "OTHER";

export type FamilyAccessLevel = "NONE" | "CHILD" | "MEMBER" | "CO_ADMIN";

export interface Resident {
  id: string;
  flat_id: string;
  flat_number?: string | null;
  user_id?: string | null;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  resident_type: string;
  is_primary: boolean;
  is_active: boolean;
}

export interface VaccinationSummary {
  total: number;
  completed: number;
  overdue: number;
  due_soon: number;
  upcoming: number;
  next_due_name: string | null;
  next_due_date: string | null;
}

export interface VaccinationRecord {
  id: string;
  family_member_id: string;
  vaccine_name: string;
  dose_label: string | null;
  due_date: string;
  administered_date: string | null;
  status: "COMPLETED" | "OVERDUE" | "DUE_SOON" | "UPCOMING" | string;
  provider_name: string | null;
  batch_number: string | null;
  notes: string | null;
  source: string;
}

export interface VaccinationListResponse {
  member_id: string;
  full_name: string;
  date_of_birth: string | null;
  is_infant: boolean;
  summary: VaccinationSummary;
  items: VaccinationRecord[];
}

export interface FamilyMember {
  id: string;
  resident_id: string;
  full_name: string;
  relationship_to_resident: FamilyRelationship;
  date_of_birth: string | null;
  phone: string | null;
  email: string | null;
  access_level: FamilyAccessLevel;
  is_active: boolean;
  has_login: boolean;
  is_infant?: boolean;
  vaccination_summary?: VaccinationSummary | null;
}
