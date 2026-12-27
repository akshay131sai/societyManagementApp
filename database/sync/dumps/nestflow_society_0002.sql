--
-- PostgreSQL database dump
--

\restrict 6syMPhEvyarTR2B2jyejjYCK0Y0kaQuLpKkiRkXuNpZbI3yziyBq9Ec0vuUxnhF

-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.work_tasks DROP CONSTRAINT IF EXISTS fk_work_tasks_verified_by_users;
ALTER TABLE IF EXISTS ONLY public.work_tasks DROP CONSTRAINT IF EXISTS fk_work_tasks_schedule_id_work_schedules;
ALTER TABLE IF EXISTS ONLY public.work_tasks DROP CONSTRAINT IF EXISTS fk_work_tasks_completed_by_users;
ALTER TABLE IF EXISTS ONLY public.work_tasks DROP CONSTRAINT IF EXISTS fk_work_tasks_complaint_id_complaints;
ALTER TABLE IF EXISTS ONLY public.work_tasks DROP CONSTRAINT IF EXISTS fk_work_tasks_building_id_buildings;
ALTER TABLE IF EXISTS ONLY public.work_tasks DROP CONSTRAINT IF EXISTS fk_work_tasks_assigned_to_users;
ALTER TABLE IF EXISTS ONLY public.work_schedules DROP CONSTRAINT IF EXISTS fk_work_schedules_building_id_buildings;
ALTER TABLE IF EXISTS ONLY public.work_schedules DROP CONSTRAINT IF EXISTS fk_work_schedules_assigned_to_users;
ALTER TABLE IF EXISTS ONLY public.water_readings DROP CONSTRAINT IF EXISTS fk_water_readings_recorded_by_users;
ALTER TABLE IF EXISTS ONLY public.water_readings DROP CONSTRAINT IF EXISTS fk_water_readings_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.visitors DROP CONSTRAINT IF EXISTS fk_visitors_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.visitors DROP CONSTRAINT IF EXISTS fk_visitors_checked_out_by_users;
ALTER TABLE IF EXISTS ONLY public.visitors DROP CONSTRAINT IF EXISTS fk_visitors_checked_in_by_users;
ALTER TABLE IF EXISTS ONLY public.visitors DROP CONSTRAINT IF EXISTS fk_visitors_approved_by_users;
ALTER TABLE IF EXISTS ONLY public.vehicles DROP CONSTRAINT IF EXISTS fk_vehicles_parking_slot_id_parking_slots;
ALTER TABLE IF EXISTS ONLY public.vehicles DROP CONSTRAINT IF EXISTS fk_vehicles_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.user_roles DROP CONSTRAINT IF EXISTS fk_user_roles_user_id_users;
ALTER TABLE IF EXISTS ONLY public.user_roles DROP CONSTRAINT IF EXISTS fk_user_roles_role_id_roles;
ALTER TABLE IF EXISTS ONLY public.user_roles DROP CONSTRAINT IF EXISTS fk_user_roles_assigned_by_users;
ALTER TABLE IF EXISTS ONLY public.theme_settings DROP CONSTRAINT IF EXISTS fk_theme_settings_updated_by_users;
ALTER TABLE IF EXISTS ONLY public.security_incidents DROP CONSTRAINT IF EXISTS fk_security_incidents_reported_by_users;
ALTER TABLE IF EXISTS ONLY public.security_incidents DROP CONSTRAINT IF EXISTS fk_security_incidents_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.security_incidents DROP CONSTRAINT IF EXISTS fk_security_incidents_building_id_buildings;
ALTER TABLE IF EXISTS ONLY public.role_permissions DROP CONSTRAINT IF EXISTS fk_role_permissions_role_id_roles;
ALTER TABLE IF EXISTS ONLY public.role_permissions DROP CONSTRAINT IF EXISTS fk_role_permissions_permission_id_permissions;
ALTER TABLE IF EXISTS ONLY public.residents DROP CONSTRAINT IF EXISTS fk_residents_user_id_users;
ALTER TABLE IF EXISTS ONLY public.residents DROP CONSTRAINT IF EXISTS fk_residents_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.push_tokens DROP CONSTRAINT IF EXISTS fk_push_tokens_user_id_users;
ALTER TABLE IF EXISTS ONLY public.pets DROP CONSTRAINT IF EXISTS fk_pets_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.payments DROP CONSTRAINT IF EXISTS fk_payments_recorded_by_users;
ALTER TABLE IF EXISTS ONLY public.payments DROP CONSTRAINT IF EXISTS fk_payments_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.payments DROP CONSTRAINT IF EXISTS fk_payments_bill_id_maintenance_bills;
ALTER TABLE IF EXISTS ONLY public.parking_slots DROP CONSTRAINT IF EXISTS fk_parking_slots_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.parking_slots DROP CONSTRAINT IF EXISTS fk_parking_slots_building_id_buildings;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS fk_notifications_user_id_users;
ALTER TABLE IF EXISTS ONLY public.notices DROP CONSTRAINT IF EXISTS fk_notices_building_id_buildings;
ALTER TABLE IF EXISTS ONLY public.notices DROP CONSTRAINT IF EXISTS fk_notices_block_id_blocks;
ALTER TABLE IF EXISTS ONLY public.notices DROP CONSTRAINT IF EXISTS fk_notices_author_id_users;
ALTER TABLE IF EXISTS ONLY public.notice_reads DROP CONSTRAINT IF EXISTS fk_notice_reads_user_id_users;
ALTER TABLE IF EXISTS ONLY public.notice_reads DROP CONSTRAINT IF EXISTS fk_notice_reads_notice_id_notices;
ALTER TABLE IF EXISTS ONLY public.maintenance_bills DROP CONSTRAINT IF EXISTS fk_maintenance_bills_template_version_id_bill_template_versions;
ALTER TABLE IF EXISTS ONLY public.maintenance_bills DROP CONSTRAINT IF EXISTS fk_maintenance_bills_template_id_bill_templates;
ALTER TABLE IF EXISTS ONLY public.maintenance_bills DROP CONSTRAINT IF EXISTS fk_maintenance_bills_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.maintenance_bills DROP CONSTRAINT IF EXISTS fk_maintenance_bills_billing_run_id_billing_runs;
ALTER TABLE IF EXISTS ONLY public.gas_readings DROP CONSTRAINT IF EXISTS fk_gas_readings_recorded_by_users;
ALTER TABLE IF EXISTS ONLY public.gas_readings DROP CONSTRAINT IF EXISTS fk_gas_readings_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.floors DROP CONSTRAINT IF EXISTS fk_floors_block_id_blocks;
ALTER TABLE IF EXISTS ONLY public.flats DROP CONSTRAINT IF EXISTS fk_flats_floor_id_floors;
ALTER TABLE IF EXISTS ONLY public.flats DROP CONSTRAINT IF EXISTS fk_flats_building_id_buildings;
ALTER TABLE IF EXISTS ONLY public.flats DROP CONSTRAINT IF EXISTS fk_flats_block_id_blocks;
ALTER TABLE IF EXISTS ONLY public.flat_meters DROP CONSTRAINT IF EXISTS fk_flat_meters_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.family_members DROP CONSTRAINT IF EXISTS fk_family_members_user_id_users;
ALTER TABLE IF EXISTS ONLY public.family_members DROP CONSTRAINT IF EXISTS fk_family_members_resident_id_residents;
ALTER TABLE IF EXISTS ONLY public.family_member_vaccinations DROP CONSTRAINT IF EXISTS fk_family_member_vaccinations_family_member_id_family_members;
ALTER TABLE IF EXISTS ONLY public.electricity_readings DROP CONSTRAINT IF EXISTS fk_electricity_readings_recorded_by_users;
ALTER TABLE IF EXISTS ONLY public.electricity_readings DROP CONSTRAINT IF EXISTS fk_electricity_readings_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.complaints DROP CONSTRAINT IF EXISTS fk_complaints_raised_by_users;
ALTER TABLE IF EXISTS ONLY public.complaints DROP CONSTRAINT IF EXISTS fk_complaints_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.complaints DROP CONSTRAINT IF EXISTS fk_complaints_assigned_to_users;
ALTER TABLE IF EXISTS ONLY public.complaint_comments DROP CONSTRAINT IF EXISTS fk_complaint_comments_complaint_id_complaints;
ALTER TABLE IF EXISTS ONLY public.complaint_comments DROP CONSTRAINT IF EXISTS fk_complaint_comments_author_id_users;
ALTER TABLE IF EXISTS ONLY public.blocks DROP CONSTRAINT IF EXISTS fk_blocks_building_id_buildings;
ALTER TABLE IF EXISTS ONLY public.billing_runs DROP CONSTRAINT IF EXISTS fk_billing_runs_template_version_id_bill_template_versions;
ALTER TABLE IF EXISTS ONLY public.billing_runs DROP CONSTRAINT IF EXISTS fk_billing_runs_template_id_bill_templates;
ALTER TABLE IF EXISTS ONLY public.billing_runs DROP CONSTRAINT IF EXISTS fk_billing_runs_published_by_users;
ALTER TABLE IF EXISTS ONLY public.billing_runs DROP CONSTRAINT IF EXISTS fk_billing_runs_created_by_users;
ALTER TABLE IF EXISTS ONLY public.bill_templates DROP CONSTRAINT IF EXISTS fk_bill_templates_created_by_users;
ALTER TABLE IF EXISTS ONLY public.bill_template_versions DROP CONSTRAINT IF EXISTS fk_bill_template_versions_template_id_bill_templates;
ALTER TABLE IF EXISTS ONLY public.bill_template_versions DROP CONSTRAINT IF EXISTS fk_bill_template_versions_created_by_users;
ALTER TABLE IF EXISTS ONLY public.bill_template_assignments DROP CONSTRAINT IF EXISTS fk_bill_template_assignments_template_id_bill_templates;
ALTER TABLE IF EXISTS ONLY public.bill_template_assignments DROP CONSTRAINT IF EXISTS fk_bill_template_assignments_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.bill_template_assignments DROP CONSTRAINT IF EXISTS fk_bill_template_assignments_building_id_buildings;
ALTER TABLE IF EXISTS ONLY public.bill_template_assignments DROP CONSTRAINT IF EXISTS fk_bill_template_assignments_block_id_blocks;
ALTER TABLE IF EXISTS ONLY public.bill_line_items DROP CONSTRAINT IF EXISTS fk_bill_line_items_bill_id_maintenance_bills;
ALTER TABLE IF EXISTS ONLY public.audit_logs DROP CONSTRAINT IF EXISTS fk_audit_logs_actor_id_users;
ALTER TABLE IF EXISTS ONLY public.amenity_bookings DROP CONSTRAINT IF EXISTS fk_amenity_bookings_flat_id_flats;
ALTER TABLE IF EXISTS ONLY public.amenity_bookings DROP CONSTRAINT IF EXISTS fk_amenity_bookings_booked_by_users;
ALTER TABLE IF EXISTS ONLY public.amenity_bookings DROP CONSTRAINT IF EXISTS fk_amenity_bookings_approved_by_users;
ALTER TABLE IF EXISTS ONLY public.amenity_bookings DROP CONSTRAINT IF EXISTS fk_amenity_bookings_amenity_id_amenities;
ALTER TABLE IF EXISTS ONLY public.amenities DROP CONSTRAINT IF EXISTS fk_amenities_building_id_buildings;
DROP TRIGGER IF EXISTS trg_template_version_no_delete ON public.bill_template_versions;
DROP TRIGGER IF EXISTS trg_template_version_immutable ON public.bill_template_versions;
DROP TRIGGER IF EXISTS trg_line_item_guard ON public.bill_line_items;
DROP TRIGGER IF EXISTS trg_floors_recascade_flats ON public.floors;
DROP TRIGGER IF EXISTS trg_flats_derive_parents ON public.flats;
DROP TRIGGER IF EXISTS trg_bill_no_delete ON public.maintenance_bills;
DROP TRIGGER IF EXISTS trg_bill_guard ON public.maintenance_bills;
DROP INDEX IF EXISTS public.ux_work_tasks_occurrence;
DROP INDEX IF EXISTS public.ux_visitors_pass_code;
DROP INDEX IF EXISTS public.ux_vehicle_registration;
DROP INDEX IF EXISTS public.ux_users_email_lower;
DROP INDEX IF EXISTS public.ux_residents_primary;
DROP INDEX IF EXISTS public.ux_payments_provider;
DROP INDEX IF EXISTS public.ux_parking_slot_number;
DROP INDEX IF EXISTS public.ux_family_members_email;
DROP INDEX IF EXISTS public.ux_bills_flat_period;
DROP INDEX IF EXISTS public.ux_billing_runs_period;
DROP INDEX IF EXISTS public.ux_bill_templates_name;
DROP INDEX IF EXISTS public.ux_amenities_name;
DROP INDEX IF EXISTS public.ix_work_tasks_open;
DROP INDEX IF EXISTS public.ix_work_tasks_department;
DROP INDEX IF EXISTS public.ix_work_tasks_complaint;
DROP INDEX IF EXISTS public.ix_work_tasks_assignee;
DROP INDEX IF EXISTS public.ix_work_schedules_due;
DROP INDEX IF EXISTS public.ix_work_schedules_department;
DROP INDEX IF EXISTS public.ix_water_period;
DROP INDEX IF EXISTS public.ix_water_flat_date;
DROP INDEX IF EXISTS public.ix_visitors_status;
DROP INDEX IF EXISTS public.ix_visitors_on_premises;
DROP INDEX IF EXISTS public.ix_visitors_flat;
DROP INDEX IF EXISTS public.ix_visitors_expected;
DROP INDEX IF EXISTS public.ix_vehicles_flat;
DROP INDEX IF EXISTS public.ix_utility_sync_logs_type_started;
DROP INDEX IF EXISTS public.ix_users_active;
DROP INDEX IF EXISTS public.ix_user_roles_user;
DROP INDEX IF EXISTS public.ix_residents_user;
DROP INDEX IF EXISTS public.ix_residents_flat;
DROP INDEX IF EXISTS public.ix_residents_email;
DROP INDEX IF EXISTS public.ix_push_tokens_user_active;
DROP INDEX IF EXISTS public.ix_pets_flat;
DROP INDEX IF EXISTS public.ix_permissions_resource;
DROP INDEX IF EXISTS public.ix_payments_flat;
DROP INDEX IF EXISTS public.ix_payments_bill;
DROP INDEX IF EXISTS public.ix_parking_flat;
DROP INDEX IF EXISTS public.ix_parking_available;
DROP INDEX IF EXISTS public.ix_notifications_user;
DROP INDEX IF EXISTS public.ix_notifications_unread;
DROP INDEX IF EXISTS public.ix_notices_published;
DROP INDEX IF EXISTS public.ix_notices_pinned;
DROP INDEX IF EXISTS public.ix_notices_category;
DROP INDEX IF EXISTS public.ix_notice_reads_user;
DROP INDEX IF EXISTS public.ix_line_items_bill;
DROP INDEX IF EXISTS public.ix_incidents_status;
DROP INDEX IF EXISTS public.ix_incidents_open;
DROP INDEX IF EXISTS public.ix_incidents_occurred;
DROP INDEX IF EXISTS public.ix_gas_period;
DROP INDEX IF EXISTS public.ix_gas_flat_date;
DROP INDEX IF EXISTS public.ix_fm_vaccinations_member;
DROP INDEX IF EXISTS public.ix_fm_vaccinations_due;
DROP INDEX IF EXISTS public.ix_floors_block;
DROP INDEX IF EXISTS public.ix_flats_occupancy;
DROP INDEX IF EXISTS public.ix_flats_floor;
DROP INDEX IF EXISTS public.ix_flats_building;
DROP INDEX IF EXISTS public.ix_flats_block;
DROP INDEX IF EXISTS public.ix_flat_meters_flat;
DROP INDEX IF EXISTS public.ix_family_members_user;
DROP INDEX IF EXISTS public.ix_family_members_resident;
DROP INDEX IF EXISTS public.ix_elec_period;
DROP INDEX IF EXISTS public.ix_elec_flat_date;
DROP INDEX IF EXISTS public.ix_complaints_status;
DROP INDEX IF EXISTS public.ix_complaints_open_due;
DROP INDEX IF EXISTS public.ix_complaints_flat;
DROP INDEX IF EXISTS public.ix_complaints_category;
DROP INDEX IF EXISTS public.ix_complaints_assignee;
DROP INDEX IF EXISTS public.ix_complaint_comments_complaint;
DROP INDEX IF EXISTS public.ix_buildings_sort;
DROP INDEX IF EXISTS public.ix_bookings_upcoming;
DROP INDEX IF EXISTS public.ix_bookings_flat;
DROP INDEX IF EXISTS public.ix_bookings_amenity_date;
DROP INDEX IF EXISTS public.ix_blocks_building;
DROP INDEX IF EXISTS public.ix_bills_status;
DROP INDEX IF EXISTS public.ix_bills_run;
DROP INDEX IF EXISTS public.ix_bills_flat;
DROP INDEX IF EXISTS public.ix_bills_due;
DROP INDEX IF EXISTS public.ix_billing_runs_status;
DROP INDEX IF EXISTS public.ix_bill_template_versions_template;
DROP INDEX IF EXISTS public.ix_audit_logs_created;
DROP INDEX IF EXISTS public.ix_audit_logs_actor;
DROP INDEX IF EXISTS public.ix_audit_logs_action;
DROP INDEX IF EXISTS public.ix_assignments_template;
DROP INDEX IF EXISTS public.ix_assignments_flat;
DROP INDEX IF EXISTS public.ix_amenities_active;
ALTER TABLE IF EXISTS ONLY public.water_readings DROP CONSTRAINT IF EXISTS water_flat_date;
ALTER TABLE IF EXISTS ONLY public.flat_meters DROP CONSTRAINT IF EXISTS ux_flat_meters_type_number;
ALTER TABLE IF EXISTS ONLY public.utility_integration_configs DROP CONSTRAINT IF EXISTS uq_utility_integration_configs_utility_type;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS uq_users_firebase_uid;
ALTER TABLE IF EXISTS ONLY public.roles DROP CONSTRAINT IF EXISTS uq_roles_code;
ALTER TABLE IF EXISTS ONLY public.push_tokens DROP CONSTRAINT IF EXISTS uq_push_tokens_token;
ALTER TABLE IF EXISTS ONLY public.permissions DROP CONSTRAINT IF EXISTS uq_permissions_code;
ALTER TABLE IF EXISTS ONLY public.maintenance_bills DROP CONSTRAINT IF EXISTS uq_maintenance_bills_bill_number;
ALTER TABLE IF EXISTS ONLY public.gas_readings DROP CONSTRAINT IF EXISTS uq_gas_readings_gas_flat_date;
ALTER TABLE IF EXISTS ONLY public.complaints DROP CONSTRAINT IF EXISTS uq_complaints_ticket_number;
ALTER TABLE IF EXISTS ONLY public.buildings DROP CONSTRAINT IF EXISTS uq_buildings_code;
ALTER TABLE IF EXISTS ONLY public.bill_template_versions DROP CONSTRAINT IF EXISTS template_version;
ALTER TABLE IF EXISTS ONLY public.work_tasks DROP CONSTRAINT IF EXISTS pk_work_tasks;
ALTER TABLE IF EXISTS ONLY public.work_schedules DROP CONSTRAINT IF EXISTS pk_work_schedules;
ALTER TABLE IF EXISTS ONLY public.water_readings DROP CONSTRAINT IF EXISTS pk_water_readings;
ALTER TABLE IF EXISTS ONLY public.visitors DROP CONSTRAINT IF EXISTS pk_visitors;
ALTER TABLE IF EXISTS ONLY public.vehicles DROP CONSTRAINT IF EXISTS pk_vehicles;
ALTER TABLE IF EXISTS ONLY public.utility_sync_logs DROP CONSTRAINT IF EXISTS pk_utility_sync_logs;
ALTER TABLE IF EXISTS ONLY public.utility_integration_configs DROP CONSTRAINT IF EXISTS pk_utility_integration_configs;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS pk_users;
ALTER TABLE IF EXISTS ONLY public.user_roles DROP CONSTRAINT IF EXISTS pk_user_roles;
ALTER TABLE IF EXISTS ONLY public.theme_settings DROP CONSTRAINT IF EXISTS pk_theme_settings;
ALTER TABLE IF EXISTS ONLY public.society_settings DROP CONSTRAINT IF EXISTS pk_society_settings;
ALTER TABLE IF EXISTS ONLY public.security_incidents DROP CONSTRAINT IF EXISTS pk_security_incidents;
ALTER TABLE IF EXISTS ONLY public.roles DROP CONSTRAINT IF EXISTS pk_roles;
ALTER TABLE IF EXISTS ONLY public.role_permissions DROP CONSTRAINT IF EXISTS pk_role_permissions;
ALTER TABLE IF EXISTS ONLY public.residents DROP CONSTRAINT IF EXISTS pk_residents;
ALTER TABLE IF EXISTS ONLY public.push_tokens DROP CONSTRAINT IF EXISTS pk_push_tokens;
ALTER TABLE IF EXISTS ONLY public.pets DROP CONSTRAINT IF EXISTS pk_pets;
ALTER TABLE IF EXISTS ONLY public.permissions DROP CONSTRAINT IF EXISTS pk_permissions;
ALTER TABLE IF EXISTS ONLY public.payments DROP CONSTRAINT IF EXISTS pk_payments;
ALTER TABLE IF EXISTS ONLY public.parking_slots DROP CONSTRAINT IF EXISTS pk_parking_slots;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS pk_notifications;
ALTER TABLE IF EXISTS ONLY public.notices DROP CONSTRAINT IF EXISTS pk_notices;
ALTER TABLE IF EXISTS ONLY public.notice_reads DROP CONSTRAINT IF EXISTS pk_notice_reads;
ALTER TABLE IF EXISTS ONLY public.maintenance_bills DROP CONSTRAINT IF EXISTS pk_maintenance_bills;
ALTER TABLE IF EXISTS ONLY public.gas_readings DROP CONSTRAINT IF EXISTS pk_gas_readings;
ALTER TABLE IF EXISTS ONLY public.floors DROP CONSTRAINT IF EXISTS pk_floors;
ALTER TABLE IF EXISTS ONLY public.flats DROP CONSTRAINT IF EXISTS pk_flats;
ALTER TABLE IF EXISTS ONLY public.flat_meters DROP CONSTRAINT IF EXISTS pk_flat_meters;
ALTER TABLE IF EXISTS ONLY public.family_members DROP CONSTRAINT IF EXISTS pk_family_members;
ALTER TABLE IF EXISTS ONLY public.family_member_vaccinations DROP CONSTRAINT IF EXISTS pk_family_member_vaccinations;
ALTER TABLE IF EXISTS ONLY public.electricity_readings DROP CONSTRAINT IF EXISTS pk_electricity_readings;
ALTER TABLE IF EXISTS ONLY public.complaints DROP CONSTRAINT IF EXISTS pk_complaints;
ALTER TABLE IF EXISTS ONLY public.complaint_comments DROP CONSTRAINT IF EXISTS pk_complaint_comments;
ALTER TABLE IF EXISTS ONLY public.buildings DROP CONSTRAINT IF EXISTS pk_buildings;
ALTER TABLE IF EXISTS ONLY public.blocks DROP CONSTRAINT IF EXISTS pk_blocks;
ALTER TABLE IF EXISTS ONLY public.billing_runs DROP CONSTRAINT IF EXISTS pk_billing_runs;
ALTER TABLE IF EXISTS ONLY public.bill_templates DROP CONSTRAINT IF EXISTS pk_bill_templates;
ALTER TABLE IF EXISTS ONLY public.bill_template_versions DROP CONSTRAINT IF EXISTS pk_bill_template_versions;
ALTER TABLE IF EXISTS ONLY public.bill_template_assignments DROP CONSTRAINT IF EXISTS pk_bill_template_assignments;
ALTER TABLE IF EXISTS ONLY public.bill_line_items DROP CONSTRAINT IF EXISTS pk_bill_line_items;
ALTER TABLE IF EXISTS ONLY public.audit_logs DROP CONSTRAINT IF EXISTS pk_audit_logs;
ALTER TABLE IF EXISTS ONLY public.amenity_bookings DROP CONSTRAINT IF EXISTS pk_amenity_bookings;
ALTER TABLE IF EXISTS ONLY public.amenities DROP CONSTRAINT IF EXISTS pk_amenities;
ALTER TABLE IF EXISTS ONLY public.flats DROP CONSTRAINT IF EXISTS number;
ALTER TABLE IF EXISTS ONLY public.notice_reads DROP CONSTRAINT IF EXISTS notice_user;
ALTER TABLE IF EXISTS ONLY public.amenity_bookings DROP CONSTRAINT IF EXISTS no_overlapping_bookings;
ALTER TABLE IF EXISTS ONLY public.electricity_readings DROP CONSTRAINT IF EXISTS electricity_flat_date;
ALTER TABLE IF EXISTS ONLY public.blocks DROP CONSTRAINT IF EXISTS building_code;
ALTER TABLE IF EXISTS ONLY public.floors DROP CONSTRAINT IF EXISTS block_number;
ALTER TABLE IF EXISTS ONLY public.alembic_version DROP CONSTRAINT IF EXISTS alembic_version_pkc;
ALTER TABLE IF EXISTS public.audit_logs ALTER COLUMN id DROP DEFAULT;
DROP TABLE IF EXISTS public.work_tasks;
DROP TABLE IF EXISTS public.work_schedules;
DROP TABLE IF EXISTS public.water_readings;
DROP TABLE IF EXISTS public.visitors;
DROP TABLE IF EXISTS public.vehicles;
DROP TABLE IF EXISTS public.utility_sync_logs;
DROP TABLE IF EXISTS public.utility_integration_configs;
DROP TABLE IF EXISTS public.users;
DROP TABLE IF EXISTS public.user_roles;
DROP TABLE IF EXISTS public.theme_settings;
DROP TABLE IF EXISTS public.society_settings;
DROP TABLE IF EXISTS public.security_incidents;
DROP TABLE IF EXISTS public.roles;
DROP TABLE IF EXISTS public.role_permissions;
DROP TABLE IF EXISTS public.residents;
DROP TABLE IF EXISTS public.push_tokens;
DROP TABLE IF EXISTS public.pets;
DROP TABLE IF EXISTS public.permissions;
DROP TABLE IF EXISTS public.payments;
DROP TABLE IF EXISTS public.parking_slots;
DROP TABLE IF EXISTS public.notifications;
DROP TABLE IF EXISTS public.notices;
DROP TABLE IF EXISTS public.notice_reads;
DROP TABLE IF EXISTS public.maintenance_bills;
DROP TABLE IF EXISTS public.gas_readings;
DROP TABLE IF EXISTS public.floors;
DROP TABLE IF EXISTS public.flats;
DROP TABLE IF EXISTS public.flat_meters;
DROP TABLE IF EXISTS public.family_members;
DROP TABLE IF EXISTS public.family_member_vaccinations;
DROP TABLE IF EXISTS public.electricity_readings;
DROP TABLE IF EXISTS public.complaints;
DROP SEQUENCE IF EXISTS public.complaint_ticket_seq;
DROP TABLE IF EXISTS public.complaint_comments;
DROP TABLE IF EXISTS public.buildings;
DROP TABLE IF EXISTS public.blocks;
DROP TABLE IF EXISTS public.billing_runs;
DROP TABLE IF EXISTS public.bill_templates;
DROP TABLE IF EXISTS public.bill_template_versions;
DROP TABLE IF EXISTS public.bill_template_assignments;
DROP TABLE IF EXISTS public.bill_line_items;
DROP SEQUENCE IF EXISTS public.audit_logs_id_seq;
DROP TABLE IF EXISTS public.audit_logs;
DROP TABLE IF EXISTS public.amenity_bookings;
DROP TABLE IF EXISTS public.amenities;
DROP TABLE IF EXISTS public.alembic_version;
DROP FUNCTION IF EXISTS public.nf_template_version_no_delete();
DROP FUNCTION IF EXISTS public.nf_template_version_immutable();
DROP FUNCTION IF EXISTS public.nf_line_item_guard();
DROP FUNCTION IF EXISTS public.nf_floor_recascade_flats();
DROP FUNCTION IF EXISTS public.nf_flat_derive_parents();
DROP FUNCTION IF EXISTS public.nf_bill_no_delete();
DROP FUNCTION IF EXISTS public.nf_bill_guard();
DROP TYPE IF EXISTS public.visitor_type;
DROP TYPE IF EXISTS public.visitor_status;
DROP TYPE IF EXISTS public.vehicle_type;
DROP TYPE IF EXISTS public.theme_mode;
DROP TYPE IF EXISTS public.task_status;
DROP TYPE IF EXISTS public.slot_type;
DROP TYPE IF EXISTS public.resident_type;
DROP TYPE IF EXISTS public.recurrence;
DROP TYPE IF EXISTS public.priority;
DROP TYPE IF EXISTS public.pet_type;
DROP TYPE IF EXISTS public.payment_status;
DROP TYPE IF EXISTS public.payment_method;
DROP TYPE IF EXISTS public.occupancy_status;
DROP TYPE IF EXISTS public.notification_channel;
DROP TYPE IF EXISTS public.notice_category;
DROP TYPE IF EXISTS public.incident_status;
DROP TYPE IF EXISTS public.incident_severity;
DROP TYPE IF EXISTS public.family_relationship;
DROP TYPE IF EXISTS public.family_access_level;
DROP TYPE IF EXISTS public.department;
DROP TYPE IF EXISTS public.complaint_status;
DROP TYPE IF EXISTS public.complaint_category;
DROP TYPE IF EXISTS public.booking_status;
DROP TYPE IF EXISTS public.billing_run_status;
DROP TYPE IF EXISTS public.billing_frequency;
DROP TYPE IF EXISTS public.bill_status;
DROP TYPE IF EXISTS public.audience_scope;
DROP TYPE IF EXISTS public.assignment_scope;
DROP EXTENSION IF EXISTS btree_gist;
--
-- Name: btree_gist; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;


--
-- Name: EXTENSION btree_gist; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';


--
-- Name: assignment_scope; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.assignment_scope AS ENUM (
    'ALL',
    'BUILDING',
    'BLOCK',
    'FLAT_TYPE',
    'FLAT'
);


--
-- Name: audience_scope; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.audience_scope AS ENUM (
    'ALL',
    'BUILDING',
    'BLOCK',
    'OWNERS',
    'TENANTS',
    'STAFF'
);


--
-- Name: bill_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.bill_status AS ENUM (
    'DRAFT',
    'PUBLISHED',
    'FAILED',
    'VOID'
);


--
-- Name: billing_frequency; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.billing_frequency AS ENUM (
    'MONTHLY',
    'QUARTERLY',
    'HALF_YEARLY',
    'YEARLY',
    'ONE_TIME'
);


--
-- Name: billing_run_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.billing_run_status AS ENUM (
    'PENDING',
    'RUNNING',
    'COMPLETED',
    'COMPLETED_WITH_ERRORS',
    'FAILED',
    'PUBLISHED'
);


--
-- Name: booking_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.booking_status AS ENUM (
    'PENDING',
    'CONFIRMED',
    'CANCELLED',
    'REJECTED',
    'COMPLETED',
    'NO_SHOW'
);


--
-- Name: complaint_category; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.complaint_category AS ENUM (
    'PLUMBING',
    'ELECTRICAL',
    'LIFT',
    'HOUSEKEEPING',
    'SECURITY',
    'PARKING',
    'NOISE',
    'WATER_SUPPLY',
    'COMMON_AREA',
    'BILLING',
    'OTHER'
);


--
-- Name: complaint_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.complaint_status AS ENUM (
    'OPEN',
    'ACKNOWLEDGED',
    'IN_PROGRESS',
    'RESOLVED',
    'CLOSED',
    'REJECTED',
    'REOPENED'
);


--
-- Name: department; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.department AS ENUM (
    'MAINTENANCE',
    'HOUSEKEEPING'
);


--
-- Name: family_access_level; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.family_access_level AS ENUM (
    'NONE',
    'CHILD',
    'MEMBER',
    'CO_ADMIN'
);


--
-- Name: family_relationship; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.family_relationship AS ENUM (
    'SPOUSE',
    'FATHER',
    'MOTHER',
    'SON',
    'DAUGHTER',
    'BROTHER',
    'SISTER',
    'GRANDPARENT',
    'GRANDCHILD',
    'OTHER'
);


--
-- Name: incident_severity; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.incident_severity AS ENUM (
    'INFO',
    'MINOR',
    'MAJOR',
    'CRITICAL'
);


--
-- Name: incident_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.incident_status AS ENUM (
    'REPORTED',
    'INVESTIGATING',
    'RESOLVED',
    'CLOSED'
);


--
-- Name: notice_category; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.notice_category AS ENUM (
    'GENERAL',
    'URGENT',
    'MAINTENANCE',
    'EVENT',
    'MEETING',
    'BILLING',
    'SECURITY'
);


--
-- Name: notification_channel; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.notification_channel AS ENUM (
    'IN_APP',
    'EMAIL',
    'PUSH',
    'SMS',
    'WHATSAPP'
);


--
-- Name: occupancy_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.occupancy_status AS ENUM (
    'OWNER_OCCUPIED',
    'RENTED',
    'VACANT'
);


--
-- Name: payment_method; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.payment_method AS ENUM (
    'CASH',
    'CHEQUE',
    'NEFT',
    'UPI',
    'CARD',
    'NETBANKING',
    'ADJUSTMENT'
);


--
-- Name: payment_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.payment_status AS ENUM (
    'UNPAID',
    'PARTIAL',
    'PAID',
    'OVERDUE',
    'PENDING',
    'SUCCESS',
    'FAILED',
    'REFUNDED'
);


--
-- Name: pet_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.pet_type AS ENUM (
    'DOG',
    'CAT',
    'BIRD',
    'OTHER'
);


--
-- Name: priority; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.priority AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH',
    'URGENT'
);


--
-- Name: recurrence; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.recurrence AS ENUM (
    'DAILY',
    'WEEKLY',
    'FORTNIGHTLY',
    'MONTHLY',
    'QUARTERLY',
    'HALF_YEARLY',
    'YEARLY'
);


--
-- Name: resident_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.resident_type AS ENUM (
    'OWNER',
    'TENANT'
);


--
-- Name: slot_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.slot_type AS ENUM (
    'TWO_WHEELER',
    'FOUR_WHEELER',
    'VISITOR',
    'HANDICAPPED'
);


--
-- Name: task_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.task_status AS ENUM (
    'PENDING',
    'IN_PROGRESS',
    'COMPLETED',
    'VERIFIED',
    'CANCELLED',
    'SKIPPED'
);


--
-- Name: theme_mode; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.theme_mode AS ENUM (
    'light',
    'dark',
    'system'
);


--
-- Name: vehicle_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.vehicle_type AS ENUM (
    'TWO_WHEELER',
    'FOUR_WHEELER',
    'BICYCLE',
    'OTHER'
);


--
-- Name: visitor_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.visitor_status AS ENUM (
    'EXPECTED',
    'AWAITING_APPROVAL',
    'APPROVED',
    'DENIED',
    'CHECKED_IN',
    'CHECKED_OUT',
    'EXPIRED'
);


--
-- Name: visitor_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.visitor_type AS ENUM (
    'GUEST',
    'DELIVERY',
    'CAB',
    'SERVICE',
    'DOMESTIC_HELP',
    'VENDOR',
    'OTHER'
);


--
-- Name: nf_bill_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nf_bill_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.status = 'DRAFT' OR OLD.status = 'FAILED' THEN
        RETURN NEW;   -- a draft may still be edited or discarded
    END IF;

    -- PUBLISHED -> VOID is the one status change allowed.
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NOT (OLD.status = 'PUBLISHED' AND NEW.status = 'VOID') THEN
        RAISE EXCEPTION
            'Bill % is published; its status cannot change to %.',
            OLD.bill_number, NEW.status
            USING ERRCODE = 'restrict_violation';
    END IF;

    IF  NEW.total               IS DISTINCT FROM OLD.total
     OR NEW.subtotal            IS DISTINCT FROM OLD.subtotal
     OR NEW.penalty             IS DISTINCT FROM OLD.penalty
     OR NEW.discount            IS DISTINCT FROM OLD.discount
     OR NEW.tax                 IS DISTINCT FROM OLD.tax
     OR NEW.formula_snapshot    IS DISTINCT FROM OLD.formula_snapshot
     OR NEW.input_snapshot      IS DISTINCT FROM OLD.input_snapshot
     OR NEW.calculation_trace   IS DISTINCT FROM OLD.calculation_trace
     OR NEW.template_version_id IS DISTINCT FROM OLD.template_version_id
     OR NEW.flat_id             IS DISTINCT FROM OLD.flat_id
     OR NEW.period_key          IS DISTINCT FROM OLD.period_key
     OR NEW.bill_number         IS DISTINCT FROM OLD.bill_number
    THEN
        RAISE EXCEPTION
            'Bill % is published and cannot be modified. '
            'Issue a credit note instead.', OLD.bill_number
            USING ERRCODE = 'restrict_violation';
    END IF;

    RETURN NEW;   -- amount_paid / payment_status / paid_at may change
END;
$$;


--
-- Name: nf_bill_no_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nf_bill_no_delete() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.status = 'PUBLISHED' THEN
        RAISE EXCEPTION
            'Bill % is published and cannot be deleted. Void it instead.',
            OLD.bill_number
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
END;
$$;


--
-- Name: nf_flat_derive_parents(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nf_flat_derive_parents() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
        BEGIN
            SELECT b.building_id, f.block_id
              INTO NEW.building_id, NEW.block_id
              FROM floors f
              JOIN blocks b ON b.id = f.block_id
             WHERE f.id = NEW.floor_id;

            IF NEW.building_id IS NULL THEN
                RAISE EXCEPTION 'floor % does not exist', NEW.floor_id
                    USING ERRCODE = 'foreign_key_violation';
            END IF;

            RETURN NEW;
        END;
        $$;


--
-- Name: nf_floor_recascade_flats(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nf_floor_recascade_flats() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
        BEGIN
            IF NEW.block_id IS DISTINCT FROM OLD.block_id THEN
                UPDATE flats SET floor_id = flats.floor_id WHERE floor_id = NEW.id;
            END IF;
            RETURN NEW;
        END;
        $$;


--
-- Name: nf_line_item_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nf_line_item_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE parent_status text;
BEGIN
    SELECT status INTO parent_status FROM maintenance_bills
     WHERE id = COALESCE(NEW.bill_id, OLD.bill_id);
    IF parent_status = 'PUBLISHED' THEN
        RAISE EXCEPTION
            'This bill is published; its line items cannot be changed.'
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$;


--
-- Name: nf_template_version_immutable(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nf_template_version_immutable() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.is_published THEN
        RAISE EXCEPTION
            'Template version % is published and cannot be modified. '
            'Create a new version instead.', OLD.version_number
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: nf_template_version_no_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.nf_template_version_no_delete() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.is_published THEN
        RAISE EXCEPTION
            'Template version % is published and cannot be deleted.',
            OLD.version_number
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


--
-- Name: amenities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.amenities (
    name character varying(120) NOT NULL,
    description text,
    location character varying(200),
    building_id uuid,
    capacity smallint,
    opens_at time without time zone NOT NULL,
    closes_at time without time zone NOT NULL,
    slot_minutes smallint DEFAULT '60'::smallint NOT NULL,
    booking_charge numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    max_advance_days smallint DEFAULT '30'::smallint NOT NULL,
    max_slots_per_booking smallint DEFAULT '2'::smallint NOT NULL,
    max_active_per_flat smallint DEFAULT '3'::smallint NOT NULL,
    requires_approval boolean DEFAULT false NOT NULL,
    rules text,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_amenities_active_per_flat_range CHECK (((max_active_per_flat >= 1) AND (max_active_per_flat <= 50))),
    CONSTRAINT ck_amenities_advance_days_range CHECK (((max_advance_days >= 1) AND (max_advance_days <= 365))),
    CONSTRAINT ck_amenities_capacity_positive CHECK (((capacity IS NULL) OR (capacity > 0))),
    CONSTRAINT ck_amenities_charge_non_negative CHECK ((booking_charge >= (0)::numeric)),
    CONSTRAINT ck_amenities_hours_order CHECK ((closes_at > opens_at)),
    CONSTRAINT ck_amenities_slot_minutes_range CHECK (((slot_minutes >= 15) AND (slot_minutes <= 1440))),
    CONSTRAINT ck_amenities_slots_per_booking_range CHECK (((max_slots_per_booking >= 1) AND (max_slots_per_booking <= 48)))
);


--
-- Name: amenity_bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.amenity_bookings (
    amenity_id uuid NOT NULL,
    flat_id uuid NOT NULL,
    booked_by uuid,
    booked_by_name character varying(150) NOT NULL,
    booking_date date NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    slots smallint DEFAULT '1'::smallint NOT NULL,
    guests smallint DEFAULT '0'::smallint NOT NULL,
    purpose character varying(300),
    status public.booking_status DEFAULT 'CONFIRMED'::public.booking_status NOT NULL,
    charge numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    approved_by uuid,
    approved_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    cancellation_reason character varying(300),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_amenity_bookings_charge_non_negative CHECK ((charge >= (0)::numeric)),
    CONSTRAINT ck_amenity_bookings_guests_range CHECK (((guests >= 0) AND (guests <= 500))),
    CONSTRAINT ck_amenity_bookings_slots_range CHECK (((slots >= 1) AND (slots <= 48))),
    CONSTRAINT ck_amenity_bookings_window_order CHECK ((ends_at > starts_at))
);


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id bigint NOT NULL,
    request_id character varying(40),
    action character varying(80) NOT NULL,
    actor_id uuid,
    actor_email character varying(255),
    target_type character varying(60),
    target_id character varying(80),
    changes jsonb,
    ip_address inet,
    user_agent text,
    status character varying(20) DEFAULT 'SUCCESS'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;


--
-- Name: bill_line_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bill_line_items (
    bill_id uuid NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    code character varying(40) NOT NULL,
    label character varying(80) NOT NULL,
    quantity numeric(14,3),
    unit character varying(12),
    rate numeric(14,4),
    amount numeric(14,2) NOT NULL,
    is_credit boolean DEFAULT false NOT NULL,
    meta jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL
);


--
-- Name: bill_template_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bill_template_assignments (
    template_id uuid NOT NULL,
    scope public.assignment_scope NOT NULL,
    building_id uuid,
    block_id uuid,
    flat_id uuid,
    flat_type character varying(20),
    priority integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_bill_template_assignments_scope_target CHECK ((((scope = 'ALL'::public.assignment_scope) AND (building_id IS NULL) AND (block_id IS NULL) AND (flat_id IS NULL) AND (flat_type IS NULL)) OR ((scope = 'BUILDING'::public.assignment_scope) AND (building_id IS NOT NULL) AND (block_id IS NULL) AND (flat_id IS NULL)) OR ((scope = 'BLOCK'::public.assignment_scope) AND (block_id IS NOT NULL) AND (flat_id IS NULL)) OR ((scope = 'FLAT_TYPE'::public.assignment_scope) AND (flat_type IS NOT NULL) AND (flat_id IS NULL)) OR ((scope = 'FLAT'::public.assignment_scope) AND (flat_id IS NOT NULL))))
);


--
-- Name: bill_template_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bill_template_versions (
    template_id uuid NOT NULL,
    version_number integer NOT NULL,
    formula jsonb NOT NULL,
    parameters jsonb DEFAULT '{}'::jsonb NOT NULL,
    notes text,
    is_published boolean DEFAULT false NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    CONSTRAINT ck_bill_template_versions_version_positive CHECK ((version_number > 0))
);


--
-- Name: bill_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bill_templates (
    name character varying(120) NOT NULL,
    description text,
    frequency public.billing_frequency DEFAULT 'MONTHLY'::public.billing_frequency NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    active_version_id uuid,
    created_by uuid,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: billing_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.billing_runs (
    template_id uuid NOT NULL,
    template_version_id uuid NOT NULL,
    frequency public.billing_frequency NOT NULL,
    period_key character varying(20) NOT NULL,
    period_label character varying(60) NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    due_date date NOT NULL,
    status public.billing_run_status DEFAULT 'PENDING'::public.billing_run_status NOT NULL,
    total_flats integer DEFAULT 0 NOT NULL,
    bills_generated integer DEFAULT 0 NOT NULL,
    bills_failed integer DEFAULT 0 NOT NULL,
    total_amount numeric(16,2) DEFAULT '0'::numeric NOT NULL,
    error_summary jsonb,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    published_at timestamp with time zone,
    published_by uuid,
    created_by uuid,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_billing_runs_period_order CHECK ((period_end >= period_start))
);


--
-- Name: blocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blocks (
    building_id uuid NOT NULL,
    name character varying(120) NOT NULL,
    code character varying(20) NOT NULL,
    description text,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: buildings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.buildings (
    name character varying(120) NOT NULL,
    code character varying(20) NOT NULL,
    description text,
    total_floors smallint,
    sort_order integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_buildings_floors_positive CHECK (((total_floors IS NULL) OR (total_floors > 0)))
);


--
-- Name: complaint_comments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.complaint_comments (
    complaint_id uuid NOT NULL,
    author_id uuid,
    author_name character varying(150) NOT NULL,
    body text NOT NULL,
    is_internal boolean DEFAULT false NOT NULL,
    is_system boolean DEFAULT false NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: complaint_ticket_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.complaint_ticket_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: complaints; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.complaints (
    ticket_number character varying(20) DEFAULT ((('CMP-'::text || to_char((now() AT TIME ZONE 'Asia/Kolkata'::text), 'YYYY'::text)) || '-'::text) || lpad((nextval('public.complaint_ticket_seq'::regclass))::text, 5, '0'::text)) NOT NULL,
    flat_id uuid,
    raised_by uuid,
    raised_by_name character varying(150) NOT NULL,
    title character varying(200) NOT NULL,
    description text NOT NULL,
    category public.complaint_category DEFAULT 'OTHER'::public.complaint_category NOT NULL,
    priority public.priority DEFAULT 'MEDIUM'::public.priority NOT NULL,
    status public.complaint_status DEFAULT 'OPEN'::public.complaint_status NOT NULL,
    location character varying(200),
    assigned_to uuid,
    assigned_department public.department,
    due_by timestamp with time zone,
    acknowledged_at timestamp with time zone,
    resolved_at timestamp with time zone,
    closed_at timestamp with time zone,
    resolution_notes text,
    reopen_count smallint DEFAULT '0'::smallint NOT NULL,
    rating smallint,
    rating_comment text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    photo_url character varying(500),
    work_status character varying(30),
    work_notes text,
    work_started_at timestamp with time zone,
    work_completed_at timestamp with time zone,
    CONSTRAINT ck_complaints_rating_range CHECK (((rating IS NULL) OR ((rating >= 1) AND (rating <= 5)))),
    CONSTRAINT ck_complaints_reopen_count_non_negative CHECK ((reopen_count >= 0)),
    CONSTRAINT ck_complaints_resolved_after_raised CHECK (((resolved_at IS NULL) OR (resolved_at >= created_at)))
);


--
-- Name: electricity_readings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.electricity_readings (
    flat_id uuid NOT NULL,
    consumption numeric(14,3) GENERATED ALWAYS AS ((current_reading - COALESCE(previous_reading, (0)::numeric))) STORED NOT NULL,
    amount numeric(14,2),
    recorded_by uuid,
    reading_date date NOT NULL,
    period_key character varying(20),
    previous_reading numeric(14,3),
    current_reading numeric(14,3) NOT NULL,
    meter_number character varying(40),
    remarks text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    source character varying(20) DEFAULT 'MANUAL'::character varying NOT NULL,
    external_ref character varying(120),
    CONSTRAINT ck_electricity_readings_amount_non_negative CHECK (((amount IS NULL) OR (amount >= (0)::numeric))),
    CONSTRAINT ck_electricity_readings_monotonic CHECK (((previous_reading IS NULL) OR (current_reading >= previous_reading))),
    CONSTRAINT ck_electricity_readings_reading_non_negative CHECK ((current_reading >= (0)::numeric))
);


--
-- Name: family_member_vaccinations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.family_member_vaccinations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    family_member_id uuid NOT NULL,
    vaccine_name character varying(120) NOT NULL,
    dose_label character varying(60),
    due_date date NOT NULL,
    administered_date date,
    provider_name character varying(120),
    batch_number character varying(60),
    notes text,
    source character varying(30) DEFAULT 'MANUAL'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: family_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.family_members (
    resident_id uuid NOT NULL,
    full_name character varying(150) NOT NULL,
    relationship_to_resident public.family_relationship NOT NULL,
    date_of_birth date,
    phone character varying(10),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid,
    email character varying(255),
    access_level public.family_access_level DEFAULT 'NONE'::public.family_access_level NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT ck_family_members_ck_family_members_access_needs_email CHECK (((access_level = 'NONE'::public.family_access_level) OR (email IS NOT NULL))),
    CONSTRAINT ck_family_members_phone_format CHECK (((phone IS NULL) OR ((phone)::text ~ '^[6-9][0-9]{9}$'::text)))
);


--
-- Name: flat_meters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.flat_meters (
    id uuid NOT NULL,
    flat_id uuid NOT NULL,
    utility_type character varying(20) NOT NULL,
    meter_number character varying(60) NOT NULL,
    label character varying(80),
    unit character varying(20),
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_flat_meters_ck_flat_meters_utility_type CHECK (((utility_type)::text = ANY ((ARRAY['WATER'::character varying, 'ELECTRICITY'::character varying, 'GAS'::character varying])::text[])))
);


--
-- Name: flats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.flats (
    floor_id uuid NOT NULL,
    block_id uuid NOT NULL,
    building_id uuid NOT NULL,
    flat_number character varying(30) NOT NULL,
    flat_type character varying(20),
    area_sqft numeric(10,2) NOT NULL,
    carpet_area_sqft numeric(10,2),
    occupancy_status public.occupancy_status DEFAULT 'VACANT'::public.occupancy_status NOT NULL,
    base_maintenance_override numeric(14,2),
    notes text,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_flats_area_positive CHECK ((area_sqft > (0)::numeric)),
    CONSTRAINT ck_flats_carpet_area_sane CHECK (((carpet_area_sqft IS NULL) OR ((carpet_area_sqft > (0)::numeric) AND (carpet_area_sqft <= area_sqft)))),
    CONSTRAINT ck_flats_override_non_negative CHECK (((base_maintenance_override IS NULL) OR (base_maintenance_override >= (0)::numeric)))
);


--
-- Name: floors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.floors (
    block_id uuid NOT NULL,
    number smallint NOT NULL,
    name character varying(60),
    sort_order integer DEFAULT 0 NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_floors_number_range CHECK (((number >= '-10'::integer) AND (number <= 200)))
);


--
-- Name: gas_readings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gas_readings (
    id uuid NOT NULL,
    flat_id uuid NOT NULL,
    reading_date date NOT NULL,
    period_key character varying(20),
    previous_reading numeric(14,3),
    current_reading numeric(14,3) NOT NULL,
    consumption numeric(14,3) GENERATED ALWAYS AS ((current_reading - COALESCE(previous_reading, (0)::numeric))) STORED NOT NULL,
    meter_number character varying(40),
    source character varying(20) DEFAULT 'MANUAL'::character varying NOT NULL,
    external_ref character varying(120),
    remarks text,
    recorded_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_gas_readings_ck_gas_readings_monotonic CHECK (((previous_reading IS NULL) OR (current_reading >= previous_reading))),
    CONSTRAINT ck_gas_readings_ck_gas_readings_reading_non_negative CHECK ((current_reading >= (0)::numeric))
);


--
-- Name: maintenance_bills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.maintenance_bills (
    bill_number character varying(40) NOT NULL,
    billing_run_id uuid NOT NULL,
    flat_id uuid NOT NULL,
    template_id uuid NOT NULL,
    template_version_id uuid NOT NULL,
    formula_snapshot jsonb NOT NULL,
    input_snapshot jsonb NOT NULL,
    calculation_trace jsonb DEFAULT '[]'::jsonb NOT NULL,
    period_key character varying(20) NOT NULL,
    period_label character varying(60) NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    subtotal numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    penalty numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    discount numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    tax numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    total numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    amount_paid numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    status public.bill_status DEFAULT 'DRAFT'::public.bill_status NOT NULL,
    payment_status public.payment_status DEFAULT 'UNPAID'::public.payment_status NOT NULL,
    issued_at timestamp with time zone,
    due_date date NOT NULL,
    paid_at timestamp with time zone,
    failure_reason text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_maintenance_bills_paid_non_negative CHECK ((amount_paid >= (0)::numeric)),
    CONSTRAINT ck_maintenance_bills_total_non_negative CHECK ((total >= (0)::numeric))
);


--
-- Name: notice_reads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice_reads (
    notice_id uuid NOT NULL,
    user_id uuid NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL
);


--
-- Name: notices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notices (
    title character varying(200) NOT NULL,
    body text NOT NULL,
    category public.notice_category DEFAULT 'GENERAL'::public.notice_category NOT NULL,
    priority public.priority DEFAULT 'MEDIUM'::public.priority NOT NULL,
    audience public.audience_scope DEFAULT 'ALL'::public.audience_scope NOT NULL,
    building_id uuid,
    block_id uuid,
    is_pinned boolean DEFAULT false NOT NULL,
    is_published boolean DEFAULT false NOT NULL,
    publish_at timestamp with time zone,
    expires_at timestamp with time zone,
    attachments jsonb,
    author_id uuid,
    author_name character varying(150) NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_notices_audience_target_present CHECK ((((audience <> 'BUILDING'::public.audience_scope) OR (building_id IS NOT NULL)) AND ((audience <> 'BLOCK'::public.audience_scope) OR (block_id IS NOT NULL)))),
    CONSTRAINT ck_notices_window_order CHECK (((expires_at IS NULL) OR (publish_at IS NULL) OR (expires_at > publish_at)))
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    user_id uuid NOT NULL,
    channel public.notification_channel DEFAULT 'IN_APP'::public.notification_channel NOT NULL,
    category character varying(50) NOT NULL,
    title character varying(200) NOT NULL,
    body text,
    link character varying(500),
    payload jsonb,
    is_read boolean DEFAULT false NOT NULL,
    read_at timestamp with time zone,
    sent_at timestamp with time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: parking_slots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.parking_slots (
    slot_number character varying(20) NOT NULL,
    building_id uuid,
    level character varying(20),
    slot_type public.slot_type DEFAULT 'FOUR_WHEELER'::public.slot_type NOT NULL,
    monthly_charge numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    flat_id uuid,
    notes text,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_parking_slots_charge_non_negative CHECK ((monthly_charge >= (0)::numeric))
);


--
-- Name: payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payments (
    bill_id uuid,
    flat_id uuid NOT NULL,
    amount numeric(14,2) NOT NULL,
    method public.payment_method NOT NULL,
    status public.payment_status DEFAULT 'PENDING'::public.payment_status NOT NULL,
    provider character varying(40),
    provider_payment_id character varying(120),
    provider_order_id character varying(120),
    provider_payload jsonb,
    reference_number character varying(80),
    paid_at timestamp with time zone,
    notes text,
    recorded_by uuid,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_payments_amount_positive CHECK ((amount > (0)::numeric))
);


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permissions (
    code character varying(80) NOT NULL,
    resource character varying(40) NOT NULL,
    action character varying(50) NOT NULL,
    description text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: pets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pets (
    flat_id uuid NOT NULL,
    name character varying(60) NOT NULL,
    pet_type public.pet_type NOT NULL,
    breed character varying(60),
    registration_number character varying(40),
    vaccination_expiry date,
    monthly_fee numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_pets_fee_non_negative CHECK ((monthly_fee >= (0)::numeric))
);


--
-- Name: push_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    token character varying(255) NOT NULL,
    platform character varying(20) DEFAULT 'unknown'::character varying NOT NULL,
    device_name character varying(120),
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: residents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.residents (
    flat_id uuid NOT NULL,
    user_id uuid,
    full_name character varying(150) NOT NULL,
    email character varying(255),
    phone character varying(10),
    resident_type public.resident_type NOT NULL,
    is_primary boolean DEFAULT false NOT NULL,
    move_in_date date,
    move_out_date date,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_residents_date_order CHECK (((move_out_date IS NULL) OR (move_in_date IS NULL) OR (move_out_date >= move_in_date))),
    CONSTRAINT ck_residents_phone_format CHECK (((phone IS NULL) OR ((phone)::text ~ '^[6-9][0-9]{9}$'::text)))
);


--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role_permissions (
    role_id uuid NOT NULL,
    permission_id uuid NOT NULL
);


--
-- Name: roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.roles (
    code character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    is_system boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: security_incidents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.security_incidents (
    title character varying(200) NOT NULL,
    description text NOT NULL,
    severity public.incident_severity DEFAULT 'MINOR'::public.incident_severity NOT NULL,
    status public.incident_status DEFAULT 'REPORTED'::public.incident_status NOT NULL,
    location character varying(200),
    building_id uuid,
    flat_id uuid,
    occurred_at timestamp with time zone NOT NULL,
    reported_by uuid,
    reported_by_name character varying(150) NOT NULL,
    action_taken text,
    resolved_at timestamp with time zone,
    police_reference character varying(60),
    people_involved integer,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_security_incidents_people_non_negative CHECK (((people_involved IS NULL) OR (people_involved >= 0))),
    CONSTRAINT ck_security_incidents_resolved_after_occurred CHECK (((resolved_at IS NULL) OR (resolved_at >= occurred_at)))
);


--
-- Name: society_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.society_settings (
    id smallint NOT NULL,
    society_name character varying(200) NOT NULL,
    registration_number character varying(100),
    address_line1 character varying(255),
    address_line2 character varying(255),
    city character varying(100),
    state character varying(100),
    pincode character varying(6),
    contact_email character varying(255),
    contact_phone character varying(10),
    timezone character varying(64) DEFAULT 'Asia/Kolkata'::character varying NOT NULL,
    currency character varying(3) DEFAULT 'INR'::character varying NOT NULL,
    locale character varying(10) DEFAULT 'en-IN'::character varying NOT NULL,
    financial_year_start_month smallint DEFAULT '4'::smallint NOT NULL,
    default_billing_cycle public.billing_frequency DEFAULT 'MONTHLY'::public.billing_frequency NOT NULL,
    bill_due_days smallint DEFAULT '15'::smallint NOT NULL,
    late_fee_percent numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    late_fee_grace_days smallint DEFAULT '0'::smallint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_society_settings_due_days_range CHECK (((bill_due_days >= 0) AND (bill_due_days <= 90))),
    CONSTRAINT ck_society_settings_fy_month_range CHECK (((financial_year_start_month >= 1) AND (financial_year_start_month <= 12))),
    CONSTRAINT ck_society_settings_late_fee_non_negative CHECK ((late_fee_percent >= (0)::numeric)),
    CONSTRAINT ck_society_settings_pincode_format CHECK (((pincode IS NULL) OR ((pincode)::text ~ '^[1-9][0-9]{5}$'::text))),
    CONSTRAINT ck_society_settings_singleton CHECK ((id = 1))
);


--
-- Name: theme_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.theme_settings (
    id smallint NOT NULL,
    theme_mode public.theme_mode DEFAULT 'system'::public.theme_mode NOT NULL,
    primary_color character varying(7) DEFAULT '#4F46E5'::character varying NOT NULL,
    secondary_color character varying(7) DEFAULT '#0EA5E9'::character varying NOT NULL,
    accent_color character varying(7) DEFAULT '#8B5CF6'::character varying NOT NULL,
    sidebar_color character varying(7) DEFAULT '#101828'::character varying NOT NULL,
    border_radius smallint DEFAULT '14'::smallint NOT NULL,
    logo_url character varying(500),
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_theme_settings_accent_hex CHECK (((accent_color)::text ~ '^#[0-9A-Fa-f]{6}$'::text)),
    CONSTRAINT ck_theme_settings_primary_hex CHECK (((primary_color)::text ~ '^#[0-9A-Fa-f]{6}$'::text)),
    CONSTRAINT ck_theme_settings_radius_range CHECK (((border_radius >= 0) AND (border_radius <= 32))),
    CONSTRAINT ck_theme_settings_secondary_hex CHECK (((secondary_color)::text ~ '^#[0-9A-Fa-f]{6}$'::text)),
    CONSTRAINT ck_theme_settings_sidebar_hex CHECK (((sidebar_color)::text ~ '^#[0-9A-Fa-f]{6}$'::text)),
    CONSTRAINT ck_theme_settings_singleton CHECK ((id = 1))
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    user_id uuid NOT NULL,
    role_id uuid NOT NULL,
    assigned_by uuid,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    firebase_uid character varying(128) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(10),
    full_name character varying(150) NOT NULL,
    avatar_url character varying(500),
    is_active boolean DEFAULT true NOT NULL,
    last_login_at timestamp with time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    banner_url character varying(500),
    bio text,
    interests jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT ck_users_phone_format CHECK (((phone IS NULL) OR ((phone)::text ~ '^[6-9][0-9]{9}$'::text)))
);


--
-- Name: utility_integration_configs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.utility_integration_configs (
    id uuid NOT NULL,
    utility_type character varying(20) NOT NULL,
    mode character varying(20) DEFAULT 'MANUAL'::character varying NOT NULL,
    adapter character varying(40) DEFAULT 'GENERIC_REST'::character varying NOT NULL,
    endpoint_url character varying(500),
    auth_type character varying(20) DEFAULT 'NONE'::character varying NOT NULL,
    auth_header character varying(80) DEFAULT 'Authorization'::character varying,
    auth_secret text,
    webhook_secret character varying(120),
    field_mapping jsonb,
    sync_frequency character varying(20) DEFAULT 'DAILY'::character varying NOT NULL,
    is_enabled boolean DEFAULT false NOT NULL,
    last_synced_at timestamp with time zone,
    last_sync_status character varying(20),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_utility_integration_configs_ck_utility_cfg_auth_type CHECK (((auth_type)::text = ANY ((ARRAY['NONE'::character varying, 'BEARER'::character varying, 'API_KEY'::character varying, 'BASIC'::character varying])::text[]))),
    CONSTRAINT ck_utility_integration_configs_ck_utility_cfg_freq CHECK (((sync_frequency)::text = ANY ((ARRAY['HOURLY'::character varying, 'DAILY'::character varying, 'MONTHLY'::character varying])::text[]))),
    CONSTRAINT ck_utility_integration_configs_ck_utility_cfg_mode CHECK (((mode)::text = ANY ((ARRAY['MANUAL'::character varying, 'AUTO'::character varying, 'HYBRID'::character varying])::text[]))),
    CONSTRAINT ck_utility_integration_configs_ck_utility_cfg_type CHECK (((utility_type)::text = ANY ((ARRAY['WATER'::character varying, 'ELECTRICITY'::character varying, 'GAS'::character varying])::text[])))
);


--
-- Name: utility_sync_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.utility_sync_logs (
    id uuid NOT NULL,
    utility_type character varying(20) NOT NULL,
    trigger character varying(20) NOT NULL,
    status character varying(20) NOT NULL,
    records_received integer DEFAULT 0 NOT NULL,
    records_saved integer DEFAULT 0 NOT NULL,
    records_skipped integer DEFAULT 0 NOT NULL,
    records_failed integer DEFAULT 0 NOT NULL,
    error_details jsonb,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone
);


--
-- Name: vehicles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vehicles (
    flat_id uuid NOT NULL,
    registration_number character varying(20) NOT NULL,
    vehicle_type public.vehicle_type NOT NULL,
    make character varying(40),
    model character varying(40),
    color character varying(30),
    parking_slot_id uuid,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: visitors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.visitors (
    pass_code character varying(8),
    flat_id uuid NOT NULL,
    visitor_name character varying(150) NOT NULL,
    visitor_phone character varying(10),
    visitor_type public.visitor_type DEFAULT 'GUEST'::public.visitor_type NOT NULL,
    company character varying(120),
    purpose character varying(300),
    accompanying_count smallint DEFAULT '0'::smallint NOT NULL,
    vehicle_number character varying(20),
    status public.visitor_status DEFAULT 'AWAITING_APPROVAL'::public.visitor_status NOT NULL,
    expected_from timestamp with time zone,
    expected_to timestamp with time zone,
    approved_by uuid,
    approved_at timestamp with time zone,
    denial_reason character varying(300),
    checked_in_at timestamp with time zone,
    checked_in_by uuid,
    checked_out_at timestamp with time zone,
    checked_out_by uuid,
    notes text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    approved_via character varying(20),
    confirmed_with character varying(150),
    CONSTRAINT ck_visitors_accompanying_count_range CHECK (((accompanying_count >= 0) AND (accompanying_count <= 50))),
    CONSTRAINT ck_visitors_checkout_after_checkin CHECK (((checked_out_at IS NULL) OR (checked_out_at >= checked_in_at))),
    CONSTRAINT ck_visitors_checkout_implies_checkin CHECK (((checked_out_at IS NULL) OR (checked_in_at IS NOT NULL))),
    CONSTRAINT ck_visitors_ck_visitors_approved_via_values CHECK (((approved_via IS NULL) OR ((approved_via)::text = ANY ((ARRAY['APP'::character varying, 'PHONE'::character varying, 'GUARD'::character varying])::text[])))),
    CONSTRAINT ck_visitors_ck_visitors_guard_cannot_self_admit CHECK ((((approved_via)::text IS DISTINCT FROM 'GUARD'::text) OR (status <> 'APPROVED'::public.visitor_status))),
    CONSTRAINT ck_visitors_ck_visitors_phone_needs_resident CHECK ((((approved_via)::text IS DISTINCT FROM 'PHONE'::text) OR (confirmed_with IS NOT NULL))),
    CONSTRAINT ck_visitors_phone_format CHECK (((visitor_phone IS NULL) OR ((visitor_phone)::text ~ '^[6-9][0-9]{9}$'::text))),
    CONSTRAINT ck_visitors_window_order CHECK (((expected_to IS NULL) OR (expected_from IS NULL) OR (expected_to >= expected_from)))
);


--
-- Name: water_readings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.water_readings (
    flat_id uuid NOT NULL,
    consumption numeric(14,3) GENERATED ALWAYS AS ((current_reading - COALESCE(previous_reading, (0)::numeric))) STORED NOT NULL,
    recorded_by uuid,
    reading_date date NOT NULL,
    period_key character varying(20),
    previous_reading numeric(14,3),
    current_reading numeric(14,3) NOT NULL,
    meter_number character varying(40),
    remarks text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    source character varying(20) DEFAULT 'MANUAL'::character varying NOT NULL,
    external_ref character varying(120),
    CONSTRAINT ck_water_readings_monotonic CHECK (((previous_reading IS NULL) OR (current_reading >= previous_reading))),
    CONSTRAINT ck_water_readings_reading_non_negative CHECK ((current_reading >= (0)::numeric))
);


--
-- Name: work_schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.work_schedules (
    department public.department NOT NULL,
    title character varying(200) NOT NULL,
    description text,
    area character varying(200),
    building_id uuid,
    recurrence public.recurrence NOT NULL,
    priority public.priority DEFAULT 'MEDIUM'::public.priority NOT NULL,
    assigned_to uuid,
    estimated_cost numeric(14,2),
    vendor_name character varying(150),
    vendor_phone character varying(10),
    starts_on date NOT NULL,
    next_due_on date NOT NULL,
    ends_on date,
    lead_days smallint DEFAULT '3'::smallint NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_work_schedules_cost_non_negative CHECK (((estimated_cost IS NULL) OR (estimated_cost >= (0)::numeric))),
    CONSTRAINT ck_work_schedules_date_order CHECK (((ends_on IS NULL) OR (ends_on >= starts_on))),
    CONSTRAINT ck_work_schedules_lead_days_range CHECK (((lead_days >= 0) AND (lead_days <= 90))),
    CONSTRAINT ck_work_schedules_phone_format CHECK (((vendor_phone IS NULL) OR ((vendor_phone)::text ~ '^[6-9][0-9]{9}$'::text)))
);


--
-- Name: work_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.work_tasks (
    department public.department NOT NULL,
    schedule_id uuid,
    complaint_id uuid,
    title character varying(200) NOT NULL,
    description text,
    area character varying(200),
    building_id uuid,
    status public.task_status DEFAULT 'PENDING'::public.task_status NOT NULL,
    priority public.priority DEFAULT 'MEDIUM'::public.priority NOT NULL,
    assigned_to uuid,
    due_on date NOT NULL,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    completed_by uuid,
    verified_at timestamp with time zone,
    verified_by uuid,
    completion_notes text,
    actual_cost numeric(14,2),
    vendor_name character varying(150),
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_work_tasks_completed_after_started CHECK (((completed_at IS NULL) OR (started_at IS NULL) OR (completed_at >= started_at))),
    CONSTRAINT ck_work_tasks_cost_non_negative CHECK (((actual_cost IS NULL) OR (actual_cost >= (0)::numeric))),
    CONSTRAINT ck_work_tasks_verified_implies_completed CHECK (((verified_at IS NULL) OR (completed_at IS NOT NULL)))
);


--
-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);


--
-- Data for Name: alembic_version; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.alembic_version (version_num) FROM stdin;
e6f7a8b9c0d1
\.


--
-- Data for Name: amenities; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.amenities (name, description, location, building_id, capacity, opens_at, closes_at, slot_minutes, booking_charge, max_advance_days, max_slots_per_booking, max_active_per_flat, requires_approval, rules, is_active, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: amenity_bookings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.amenity_bookings (amenity_id, flat_id, booked_by, booked_by_name, booking_date, starts_at, ends_at, slots, guests, purpose, status, charge, approved_by, approved_at, cancelled_at, cancellation_reason, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: audit_logs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.audit_logs (id, request_id, action, actor_id, actor_email, target_type, target_id, changes, ip_address, user_agent, status, created_at) FROM stdin;
1	91eb464bbb964d33	THEME_UPDATED	c1f5bc7e-ca93-452a-ac93-502f125e82bf	admin@lakeview.in	theme_settings	1	{"after": {"theme_mode": "dark", "updated_by": "c1f5bc7e-ca93-452a-ac93-502f125e82bf", "border_radius": 8, "primary_color": "#2563EB"}, "before": {"theme_mode": "system", "updated_by": null, "border_radius": 14, "primary_color": "#4F46E5"}}	\N	\N	SUCCESS	2026-08-23 07:55:35.658442+00
2	6194786a39294179	BUILDING_CREATED	c1f5bc7e-ca93-452a-ac93-502f125e82bf	admin@lakeview.in	building	67904bb9-1875-4cf1-89b6-f8caf64d304e	{"after": {"code": "LW", "name": "Lake Wing"}}	\N	\N	SUCCESS	2026-08-23 09:12:02.064689+00
3	2fb9e0d2a4004593	FLATS_BULK_CREATED	c1f5bc7e-ca93-452a-ac93-502f125e82bf	admin@lakeview.in	block	c1c39db4-5eb5-450a-acd5-d7529b296439	{"after": {"floors": "1..6", "created": 12, "pattern": "{building}-{floor}{index:02d}", "skipped": 0}}	\N	\N	SUCCESS	2026-08-23 09:12:02.176522+00
4	25405444e6f248d2	RESIDENT_CREATED	c1f5bc7e-ca93-452a-ac93-502f125e82bf	admin@lakeview.in	resident	48386810-3fa2-4ebe-b47c-50de4a8103ba	{"after": {"flat": "LW-101", "type": "OWNER", "full_name": "Priya Nair"}}	\N	\N	SUCCESS	2026-08-23 09:12:02.436947+00
5	9e751de487744f55	RESIDENT_CREATED	c1f5bc7e-ca93-452a-ac93-502f125e82bf	admin@lakeview.in	resident	aa544f65-5336-46d5-8737-ec6a8fe66df0	{"after": {"flat": "LW-102", "type": "TENANT", "full_name": "Karthik Reddy"}}	\N	\N	SUCCESS	2026-08-23 09:12:02.531423+00
\.


--
-- Data for Name: bill_line_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.bill_line_items (bill_id, sort_order, code, label, quantity, unit, rate, amount, is_credit, meta, created_at, id) FROM stdin;
\.


--
-- Data for Name: bill_template_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.bill_template_assignments (template_id, scope, building_id, block_id, flat_id, flat_type, priority, is_active, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: bill_template_versions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.bill_template_versions (template_id, version_number, formula, parameters, notes, is_published, created_by, created_at, id) FROM stdin;
\.


--
-- Data for Name: bill_templates; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.bill_templates (name, description, frequency, is_active, active_version_id, created_by, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: billing_runs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.billing_runs (template_id, template_version_id, frequency, period_key, period_label, period_start, period_end, due_date, status, total_flats, bills_generated, bills_failed, total_amount, error_summary, started_at, completed_at, published_at, published_by, created_by, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: blocks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.blocks (building_id, name, code, description, sort_order, is_active, id, created_at, updated_at) FROM stdin;
67904bb9-1875-4cf1-89b6-f8caf64d304e	Main	M	\N	0	t	c1c39db4-5eb5-450a-acd5-d7529b296439	2026-08-23 09:12:02.064689+00	2026-08-23 09:12:02.064689+00
\.


--
-- Data for Name: buildings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.buildings (name, code, description, total_floors, sort_order, is_active, id, created_at, updated_at) FROM stdin;
Lake Wing	LW	\N	6	0	t	67904bb9-1875-4cf1-89b6-f8caf64d304e	2026-08-23 09:12:02.064689+00	2026-08-23 09:12:02.064689+00
\.


--
-- Data for Name: complaint_comments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.complaint_comments (complaint_id, author_id, author_name, body, is_internal, is_system, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: complaints; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.complaints (ticket_number, flat_id, raised_by, raised_by_name, title, description, category, priority, status, location, assigned_to, assigned_department, due_by, acknowledged_at, resolved_at, closed_at, resolution_notes, reopen_count, rating, rating_comment, id, created_at, updated_at, photo_url, work_status, work_notes, work_started_at, work_completed_at) FROM stdin;
\.


--
-- Data for Name: electricity_readings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.electricity_readings (flat_id, amount, recorded_by, reading_date, period_key, previous_reading, current_reading, meter_number, remarks, id, created_at, updated_at, source, external_ref) FROM stdin;
\.


--
-- Data for Name: family_member_vaccinations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.family_member_vaccinations (id, family_member_id, vaccine_name, dose_label, due_date, administered_date, provider_name, batch_number, notes, source, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: family_members; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.family_members (resident_id, full_name, relationship_to_resident, date_of_birth, phone, id, created_at, updated_at, user_id, email, access_level, is_active) FROM stdin;
\.


--
-- Data for Name: flat_meters; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.flat_meters (id, flat_id, utility_type, meter_number, label, unit, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: flats; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.flats (floor_id, block_id, building_id, flat_number, flat_type, area_sqft, carpet_area_sqft, occupancy_status, base_maintenance_override, notes, is_active, id, created_at, updated_at) FROM stdin;
a679033a-aaee-4a2a-bf2d-82ce3ee2b2d5	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-201	2BHK	1320.00	\N	VACANT	\N	\N	t	4d1f8c0c-d169-40aa-bbea-9a25cf468325	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
a679033a-aaee-4a2a-bf2d-82ce3ee2b2d5	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-202	2BHK	1320.00	\N	VACANT	\N	\N	t	b39a5f25-e80c-4313-a3fa-26ba94d0838e	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
720c2799-0cb4-4221-aeb0-7e347896381c	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-301	2BHK	1320.00	\N	VACANT	\N	\N	t	719ba031-93d5-49da-bb2b-aa9134e2c6ce	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
720c2799-0cb4-4221-aeb0-7e347896381c	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-302	2BHK	1320.00	\N	VACANT	\N	\N	t	80dc2fb8-3814-4eab-8b52-d00209bebe4f	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
f233752d-2c61-4cd9-b564-da4bb1073558	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-401	2BHK	1320.00	\N	VACANT	\N	\N	t	304dece0-4419-469a-bd7c-5937945a25fd	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
f233752d-2c61-4cd9-b564-da4bb1073558	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-402	2BHK	1320.00	\N	VACANT	\N	\N	t	a24f179b-0230-499a-900d-9dfbcd73c332	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
768b4c33-9760-4f00-aeae-13079a5fcd4f	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-501	2BHK	1320.00	\N	VACANT	\N	\N	t	02fd87f7-c1eb-483f-af4b-9296782f75bd	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
768b4c33-9760-4f00-aeae-13079a5fcd4f	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-502	2BHK	1320.00	\N	VACANT	\N	\N	t	8215549a-4022-48f7-b1b8-531537c36488	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
e41e70c4-1f1b-4f9b-87da-9246b2f36ad4	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-601	2BHK	1320.00	\N	VACANT	\N	\N	t	086b70af-da3d-43f5-b083-fc9e52f12030	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
e41e70c4-1f1b-4f9b-87da-9246b2f36ad4	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-602	2BHK	1320.00	\N	VACANT	\N	\N	t	033d8c5a-2b0d-4e8e-8de9-c391b9956b24	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
0c959c89-aee3-47d3-8beb-3e47bc9f86fc	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-101	2BHK	1320.00	\N	OWNER_OCCUPIED	\N	\N	t	cefddde7-5197-48e5-9f1b-7dfd609d3309	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.436947+00
0c959c89-aee3-47d3-8beb-3e47bc9f86fc	c1c39db4-5eb5-450a-acd5-d7529b296439	67904bb9-1875-4cf1-89b6-f8caf64d304e	LW-102	2BHK	1320.00	\N	RENTED	\N	\N	t	81ce458b-296d-4a4c-b89d-637bf09d87bc	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.531423+00
\.


--
-- Data for Name: floors; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.floors (block_id, number, name, sort_order, id, created_at, updated_at) FROM stdin;
c1c39db4-5eb5-450a-acd5-d7529b296439	1	\N	1	0c959c89-aee3-47d3-8beb-3e47bc9f86fc	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
c1c39db4-5eb5-450a-acd5-d7529b296439	2	\N	2	a679033a-aaee-4a2a-bf2d-82ce3ee2b2d5	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
c1c39db4-5eb5-450a-acd5-d7529b296439	3	\N	3	720c2799-0cb4-4221-aeb0-7e347896381c	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
c1c39db4-5eb5-450a-acd5-d7529b296439	4	\N	4	f233752d-2c61-4cd9-b564-da4bb1073558	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
c1c39db4-5eb5-450a-acd5-d7529b296439	5	\N	5	768b4c33-9760-4f00-aeae-13079a5fcd4f	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
c1c39db4-5eb5-450a-acd5-d7529b296439	6	\N	6	e41e70c4-1f1b-4f9b-87da-9246b2f36ad4	2026-08-23 09:12:02.176522+00	2026-08-23 09:12:02.176522+00
\.


--
-- Data for Name: gas_readings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.gas_readings (id, flat_id, reading_date, period_key, previous_reading, current_reading, meter_number, source, external_ref, remarks, recorded_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: maintenance_bills; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.maintenance_bills (bill_number, billing_run_id, flat_id, template_id, template_version_id, formula_snapshot, input_snapshot, calculation_trace, period_key, period_label, period_start, period_end, subtotal, penalty, discount, tax, total, amount_paid, status, payment_status, issued_at, due_date, paid_at, failure_reason, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: notice_reads; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notice_reads (notice_id, user_id, read_at, id) FROM stdin;
\.


--
-- Data for Name: notices; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notices (title, body, category, priority, audience, building_id, block_id, is_pinned, is_published, publish_at, expires_at, attachments, author_id, author_name, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notifications (user_id, channel, category, title, body, link, payload, is_read, read_at, sent_at, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: parking_slots; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.parking_slots (slot_number, building_id, level, slot_type, monthly_charge, flat_id, notes, is_active, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.payments (bill_id, flat_id, amount, method, status, provider, provider_payment_id, provider_order_id, provider_payload, reference_number, paid_at, notes, recorded_by, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: permissions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.permissions (code, resource, action, description, id, created_at, updated_at) FROM stdin;
society.read	society	read	\N	62fa1ade-156d-4ebd-843d-54a4da1d0e85	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
society.update	society	update	\N	a0f0e8a0-94ae-4a26-a146-4d8e508ad03a	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
society.settings.manage	society	settings.manage	\N	711e9073-b5c9-4146-a254-0aab65442b04	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
theme.read	theme	read	\N	f686df0a-276f-421d-97fc-ff015491d68b	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
theme.update	theme	update	Change the society's appearance	dd2c9407-c625-4e77-b270-c113c7b882dc	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
building.read	building	read	\N	774aed88-4d65-4524-8a34-4b13612225b6	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
building.manage	building	manage	\N	f84b2140-22d1-4d93-86fc-c09230f223eb	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
block.read	block	read	\N	3d65d5a5-ea81-49c3-aa2d-591a200cedb6	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
block.manage	block	manage	\N	f1ac8740-01c1-469c-85b8-5a43e9e179f7	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
floor.read	floor	read	\N	562c896d-60cf-4dec-adc8-2c90316ce43c	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
floor.manage	floor	manage	\N	022463e8-7cf6-4721-9642-d38bb61df23b	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
flat.read	flat	read	\N	3dad9c80-cf11-431e-963f-ee94e40168e6	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
flat.manage	flat	manage	\N	b0958cfe-480c-40af-a52e-fcafa892ce3d	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
resident.read	resident	read	\N	bda28a5e-4139-445e-a646-6d64d8afbfb2	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
resident.manage	resident	manage	\N	717a4868-59cd-46e8-adb4-5518edc2bd00	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
user.read	user	read	\N	97f668e1-05a6-437f-9ac2-86408813cb9e	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
user.create	user	create	\N	5d694310-bbbe-4466-948b-364f9dde30b8	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
user.update	user	update	\N	3f06e61e-c784-4a0f-80d4-b841f57c3624	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
user.delete	user	delete	\N	3d8f21f7-9c6e-4b96-9b80-55da0b58024d	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
role.assign	role	assign	Assign roles to society users	105cb99e-121d-4944-97b7-82185ec76613	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
billing.read	billing	read	View bills (own flats only unless billing.read_all)	4454655d-8543-4a5c-a9e7-d423a202f490	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
billing.read_all	billing	read_all	View bills for every flat in the society	3d1aaaa7-e61d-4155-8dab-ab08b6e7fa8f	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
billing.create	billing	create	\N	7109f721-b0d5-40be-91d8-560e35465db9	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
billing.update	billing	update	\N	73e30d48-7263-4709-9085-b341545887e2	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
billing.publish	billing	publish	Publish a billing run — irreversible	9e54741e-3dd5-4c8a-83ba-1c30b7cb8803	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
billing.manage_template	billing	manage_template	Create and version bill templates	5828ade4-3e50-4d79-bd4c-5a18cf2b0079	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
water.read	water	read	\N	ef7361da-59b3-490a-bc79-d75a691c431c	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
water.manage	water	manage	\N	e183731a-7c2a-48c2-87ed-c7612ca6c4d9	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
electricity.read	electricity	read	\N	b2856d53-6e14-4a45-8c4e-e7b4b556ced7	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
electricity.manage	electricity	manage	\N	b99a0d82-e60f-46f5-b548-acbd8b6be39f	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
parking.read	parking	read	\N	db3f838f-56d6-4b71-93eb-1fe7bb89ec7d	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
parking.manage	parking	manage	\N	9da4d98b-8b92-4a3e-a354-24471647cdfd	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
vehicle.read	vehicle	read	\N	5e0de847-64ca-4334-a54a-3816dd109d9a	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
vehicle.manage	vehicle	manage	\N	46d79840-6a69-4ee3-a40b-8c7fa3b649ee	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
pet.read	pet	read	\N	437c5003-1229-4674-8201-3f2aa30480ba	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
pet.manage	pet	manage	\N	cda714a2-0b0a-4ffa-ae1c-eaebee9c8c1b	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
complaint.read	complaint	read	\N	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
complaint.create	complaint	create	\N	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
complaint.manage	complaint	manage	\N	d3691b03-6be3-40df-8698-ccbb3c1fadee	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
maintenance.read	maintenance	read	\N	205bdde6-1581-413d-8207-e9af498d82fe	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
maintenance.manage	maintenance	manage	\N	865af384-207c-459e-83b7-bc1dea0e7567	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
maintenance.task.progress	maintenance	task.progress	\N	11496bb6-47a7-4ae3-abd7-c426b8bce1a0	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
housekeeping.read	housekeeping	read	\N	fa342d64-e32b-487a-94be-efba5fd4df0b	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
housekeeping.manage	housekeeping	manage	\N	79b0630e-2e36-4625-941f-62c07784afc0	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
housekeeping.task.progress	housekeeping	task.progress	\N	ed00ee42-bce5-4812-8fa7-8edfac754de6	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
security.read	security	read	\N	ee0cc14b-b8bf-4159-9a46-fcfe1bb2c0f0	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
security.manage	security	manage	\N	97131927-0af6-4028-8f9e-eda491b06854	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
visitor.create	visitor	create	\N	dcda7c07-0e4a-42a4-9e14-57b988fb15fa	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
visitor.read	visitor	read	\N	02a99492-dac2-479a-9ba8-7ce8c984edf7	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
visitor.approve	visitor	approve	Approve a visitor's entry	0613e47a-09dd-49d9-9234-5dbf6b8440ac	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
notice.read	notice	read	\N	1f48fbdb-ccd5-462c-916a-d460ac8176c3	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
notice.manage	notice	manage	\N	415953c9-d296-49e8-b65c-77b918fcfc29	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
amenity.read	amenity	read	\N	f95cf918-7c8d-4daf-a4c8-df41496762b9	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
amenity.book	amenity	book	\N	326e87f1-7c70-4ffc-83bc-93fc841ed9f0	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
amenity.manage	amenity	manage	\N	691828eb-1d6f-4897-b885-49c18b26f7b0	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
payment.read	payment	read	\N	82f1b068-a21d-4a3d-8448-bf809dfbb596	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
payment.record	payment	record	\N	d7ad9778-d8b2-4e83-a60c-0517265e3fb6	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
payment.refund	payment	refund	\N	c063c5ca-7ccd-4268-9a41-af63ca2eee12	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
notification.read	notification	read	\N	ae096584-0d90-4920-b7ac-8765c0618f73	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
notification.send	notification	send	\N	b44f7ce7-af63-4c56-b8db-89206f69161b	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
report.read	report	read	\N	96fe5e98-2882-454b-9e9f-809336bb7777	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
audit.read	audit	read	\N	33f3b67b-7efc-4f21-b230-a86bf0e3dd86	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
family.manage	family	manage	Manage the household roster of your own flat, and grant or revoke family logins (own flat only unless resident.manage)	04a351a6-563f-4b4f-8e30-5379757fa235	2026-08-25 15:52:53.182668+00	2026-08-25 15:52:53.182668+00
\.


--
-- Data for Name: pets; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.pets (flat_id, name, pet_type, breed, registration_number, vaccination_expiry, monthly_fee, is_active, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: residents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.residents (flat_id, user_id, full_name, email, phone, resident_type, is_primary, move_in_date, move_out_date, is_active, id, created_at, updated_at) FROM stdin;
cefddde7-5197-48e5-9f1b-7dfd609d3309	\N	Priya Nair	\N	9845011111	OWNER	t	2023-01-20	\N	t	48386810-3fa2-4ebe-b47c-50de4a8103ba	2026-08-23 09:12:02.436947+00	2026-08-23 09:12:02.436947+00
81ce458b-296d-4a4c-b89d-637bf09d87bc	\N	Karthik Reddy	\N	9845022222	TENANT	t	2024-05-02	\N	t	aa544f65-5336-46d5-8737-ec6a8fe66df0	2026-08-23 09:12:02.531423+00	2026-08-23 09:12:02.531423+00
\.


--
-- Data for Name: role_permissions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.role_permissions (role_id, permission_id) FROM stdin;
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	db3f838f-56d6-4b71-93eb-1fe7bb89ec7d
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	4454655d-8543-4a5c-a9e7-d423a202f490
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	d7ad9778-d8b2-4e83-a60c-0517265e3fb6
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	62fa1ade-156d-4ebd-843d-54a4da1d0e85
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	02a99492-dac2-479a-9ba8-7ce8c984edf7
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	dcda7c07-0e4a-42a4-9e14-57b988fb15fa
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	bda28a5e-4139-445e-a646-6d64d8afbfb2
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	5e0de847-64ca-4334-a54a-3816dd109d9a
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	46d79840-6a69-4ee3-a40b-8c7fa3b649ee
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	326e87f1-7c70-4ffc-83bc-93fc841ed9f0
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	82f1b068-a21d-4a3d-8448-bf809dfbb596
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	cda714a2-0b0a-4ffa-ae1c-eaebee9c8c1b
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	ae096584-0d90-4920-b7ac-8765c0618f73
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	3dad9c80-cf11-431e-963f-ee94e40168e6
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	ef7361da-59b3-490a-bc79-d75a691c431c
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	437c5003-1229-4674-8201-3f2aa30480ba
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	1f48fbdb-ccd5-462c-916a-d460ac8176c3
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	b2856d53-6e14-4a45-8c4e-e7b4b556ced7
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	f95cf918-7c8d-4daf-a4c8-df41496762b9
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	f686df0a-276f-421d-97fc-ff015491d68b
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	0613e47a-09dd-49d9-9234-5dbf6b8440ac
b3bea2b8-cfb6-4415-8134-c4345971d62b	ae096584-0d90-4920-b7ac-8765c0618f73
b3bea2b8-cfb6-4415-8134-c4345971d62b	ed00ee42-bce5-4812-8fa7-8edfac754de6
b3bea2b8-cfb6-4415-8134-c4345971d62b	f686df0a-276f-421d-97fc-ff015491d68b
b3bea2b8-cfb6-4415-8134-c4345971d62b	62fa1ade-156d-4ebd-843d-54a4da1d0e85
b3bea2b8-cfb6-4415-8134-c4345971d62b	fa342d64-e32b-487a-94be-efba5fd4df0b
b3bea2b8-cfb6-4415-8134-c4345971d62b	1f48fbdb-ccd5-462c-916a-d460ac8176c3
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	97f668e1-05a6-437f-9ac2-86408813cb9e
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	62fa1ade-156d-4ebd-843d-54a4da1d0e85
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	79b0630e-2e36-4625-941f-62c07784afc0
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	fa342d64-e32b-487a-94be-efba5fd4df0b
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	d3691b03-6be3-40df-8698-ccbb3c1fadee
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	3d65d5a5-ea81-49c3-aa2d-591a200cedb6
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	ae096584-0d90-4920-b7ac-8765c0618f73
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	3dad9c80-cf11-431e-963f-ee94e40168e6
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	1f48fbdb-ccd5-462c-916a-d460ac8176c3
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	f686df0a-276f-421d-97fc-ff015491d68b
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	562c896d-60cf-4dec-adc8-2c90316ce43c
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	ed00ee42-bce5-4812-8fa7-8edfac754de6
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	774aed88-4d65-4524-8a34-4b13612225b6
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	96fe5e98-2882-454b-9e9f-809336bb7777
8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	b44f7ce7-af63-4c56-b8db-89206f69161b
f3278da8-cced-462f-a261-038a3feb440d	11496bb6-47a7-4ae3-abd7-c426b8bce1a0
f3278da8-cced-462f-a261-038a3feb440d	205bdde6-1581-413d-8207-e9af498d82fe
f3278da8-cced-462f-a261-038a3feb440d	ae096584-0d90-4920-b7ac-8765c0618f73
f3278da8-cced-462f-a261-038a3feb440d	f686df0a-276f-421d-97fc-ff015491d68b
f3278da8-cced-462f-a261-038a3feb440d	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
f3278da8-cced-462f-a261-038a3feb440d	62fa1ade-156d-4ebd-843d-54a4da1d0e85
f3278da8-cced-462f-a261-038a3feb440d	1f48fbdb-ccd5-462c-916a-d460ac8176c3
3acd3f0b-a47c-40e9-ad92-a59de64b1311	97f668e1-05a6-437f-9ac2-86408813cb9e
3acd3f0b-a47c-40e9-ad92-a59de64b1311	11496bb6-47a7-4ae3-abd7-c426b8bce1a0
3acd3f0b-a47c-40e9-ad92-a59de64b1311	62fa1ade-156d-4ebd-843d-54a4da1d0e85
3acd3f0b-a47c-40e9-ad92-a59de64b1311	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7
3acd3f0b-a47c-40e9-ad92-a59de64b1311	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
3acd3f0b-a47c-40e9-ad92-a59de64b1311	d3691b03-6be3-40df-8698-ccbb3c1fadee
3acd3f0b-a47c-40e9-ad92-a59de64b1311	3d65d5a5-ea81-49c3-aa2d-591a200cedb6
3acd3f0b-a47c-40e9-ad92-a59de64b1311	ae096584-0d90-4920-b7ac-8765c0618f73
3acd3f0b-a47c-40e9-ad92-a59de64b1311	e183731a-7c2a-48c2-87ed-c7612ca6c4d9
3acd3f0b-a47c-40e9-ad92-a59de64b1311	3dad9c80-cf11-431e-963f-ee94e40168e6
3acd3f0b-a47c-40e9-ad92-a59de64b1311	ef7361da-59b3-490a-bc79-d75a691c431c
3acd3f0b-a47c-40e9-ad92-a59de64b1311	1f48fbdb-ccd5-462c-916a-d460ac8176c3
3acd3f0b-a47c-40e9-ad92-a59de64b1311	b2856d53-6e14-4a45-8c4e-e7b4b556ced7
3acd3f0b-a47c-40e9-ad92-a59de64b1311	205bdde6-1581-413d-8207-e9af498d82fe
3acd3f0b-a47c-40e9-ad92-a59de64b1311	f686df0a-276f-421d-97fc-ff015491d68b
3acd3f0b-a47c-40e9-ad92-a59de64b1311	562c896d-60cf-4dec-adc8-2c90316ce43c
3acd3f0b-a47c-40e9-ad92-a59de64b1311	774aed88-4d65-4524-8a34-4b13612225b6
3acd3f0b-a47c-40e9-ad92-a59de64b1311	96fe5e98-2882-454b-9e9f-809336bb7777
3acd3f0b-a47c-40e9-ad92-a59de64b1311	b99a0d82-e60f-46f5-b548-acbd8b6be39f
3acd3f0b-a47c-40e9-ad92-a59de64b1311	865af384-207c-459e-83b7-bc1dea0e7567
3acd3f0b-a47c-40e9-ad92-a59de64b1311	b44f7ce7-af63-4c56-b8db-89206f69161b
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	db3f838f-56d6-4b71-93eb-1fe7bb89ec7d
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	ae096584-0d90-4920-b7ac-8765c0618f73
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	62fa1ade-156d-4ebd-843d-54a4da1d0e85
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	3dad9c80-cf11-431e-963f-ee94e40168e6
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	02a99492-dac2-479a-9ba8-7ce8c984edf7
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	1f48fbdb-ccd5-462c-916a-d460ac8176c3
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	f686df0a-276f-421d-97fc-ff015491d68b
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	dcda7c07-0e4a-42a4-9e14-57b988fb15fa
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	bda28a5e-4139-445e-a646-6d64d8afbfb2
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	ee0cc14b-b8bf-4159-9a46-fcfe1bb2c0f0
be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	5e0de847-64ca-4334-a54a-3816dd109d9a
8ca329d1-040e-4b22-836e-c1eed1d50d02	97f668e1-05a6-437f-9ac2-86408813cb9e
8ca329d1-040e-4b22-836e-c1eed1d50d02	db3f838f-56d6-4b71-93eb-1fe7bb89ec7d
8ca329d1-040e-4b22-836e-c1eed1d50d02	62fa1ade-156d-4ebd-843d-54a4da1d0e85
8ca329d1-040e-4b22-836e-c1eed1d50d02	02a99492-dac2-479a-9ba8-7ce8c984edf7
8ca329d1-040e-4b22-836e-c1eed1d50d02	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7
8ca329d1-040e-4b22-836e-c1eed1d50d02	774aed88-4d65-4524-8a34-4b13612225b6
8ca329d1-040e-4b22-836e-c1eed1d50d02	dcda7c07-0e4a-42a4-9e14-57b988fb15fa
8ca329d1-040e-4b22-836e-c1eed1d50d02	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
8ca329d1-040e-4b22-836e-c1eed1d50d02	bda28a5e-4139-445e-a646-6d64d8afbfb2
8ca329d1-040e-4b22-836e-c1eed1d50d02	5e0de847-64ca-4334-a54a-3816dd109d9a
8ca329d1-040e-4b22-836e-c1eed1d50d02	3d65d5a5-ea81-49c3-aa2d-591a200cedb6
8ca329d1-040e-4b22-836e-c1eed1d50d02	ae096584-0d90-4920-b7ac-8765c0618f73
8ca329d1-040e-4b22-836e-c1eed1d50d02	3dad9c80-cf11-431e-963f-ee94e40168e6
8ca329d1-040e-4b22-836e-c1eed1d50d02	1f48fbdb-ccd5-462c-916a-d460ac8176c3
8ca329d1-040e-4b22-836e-c1eed1d50d02	f686df0a-276f-421d-97fc-ff015491d68b
8ca329d1-040e-4b22-836e-c1eed1d50d02	562c896d-60cf-4dec-adc8-2c90316ce43c
8ca329d1-040e-4b22-836e-c1eed1d50d02	ee0cc14b-b8bf-4159-9a46-fcfe1bb2c0f0
8ca329d1-040e-4b22-836e-c1eed1d50d02	96fe5e98-2882-454b-9e9f-809336bb7777
8ca329d1-040e-4b22-836e-c1eed1d50d02	0613e47a-09dd-49d9-9234-5dbf6b8440ac
8ca329d1-040e-4b22-836e-c1eed1d50d02	b44f7ce7-af63-4c56-b8db-89206f69161b
8ca329d1-040e-4b22-836e-c1eed1d50d02	97131927-0af6-4028-8f9e-eda491b06854
c3e05e02-df76-40cc-9a28-fa121b788f00	5d694310-bbbe-4466-948b-364f9dde30b8
c3e05e02-df76-40cc-9a28-fa121b788f00	4454655d-8543-4a5c-a9e7-d423a202f490
c3e05e02-df76-40cc-9a28-fa121b788f00	c063c5ca-7ccd-4268-9a41-af63ca2eee12
c3e05e02-df76-40cc-9a28-fa121b788f00	691828eb-1d6f-4897-b885-49c18b26f7b0
c3e05e02-df76-40cc-9a28-fa121b788f00	62fa1ade-156d-4ebd-843d-54a4da1d0e85
c3e05e02-df76-40cc-9a28-fa121b788f00	d7ad9778-d8b2-4e83-a60c-0517265e3fb6
c3e05e02-df76-40cc-9a28-fa121b788f00	79b0630e-2e36-4625-941f-62c07784afc0
c3e05e02-df76-40cc-9a28-fa121b788f00	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7
c3e05e02-df76-40cc-9a28-fa121b788f00	3d8f21f7-9c6e-4b96-9b80-55da0b58024d
c3e05e02-df76-40cc-9a28-fa121b788f00	a0f0e8a0-94ae-4a26-a146-4d8e508ad03a
c3e05e02-df76-40cc-9a28-fa121b788f00	f1ac8740-01c1-469c-85b8-5a43e9e179f7
c3e05e02-df76-40cc-9a28-fa121b788f00	9da4d98b-8b92-4a3e-a354-24471647cdfd
c3e05e02-df76-40cc-9a28-fa121b788f00	46d79840-6a69-4ee3-a40b-8c7fa3b649ee
c3e05e02-df76-40cc-9a28-fa121b788f00	fa342d64-e32b-487a-94be-efba5fd4df0b
c3e05e02-df76-40cc-9a28-fa121b788f00	d3691b03-6be3-40df-8698-ccbb3c1fadee
c3e05e02-df76-40cc-9a28-fa121b788f00	33f3b67b-7efc-4f21-b230-a86bf0e3dd86
c3e05e02-df76-40cc-9a28-fa121b788f00	82f1b068-a21d-4a3d-8448-bf809dfbb596
c3e05e02-df76-40cc-9a28-fa121b788f00	cda714a2-0b0a-4ffa-ae1c-eaebee9c8c1b
c3e05e02-df76-40cc-9a28-fa121b788f00	ae096584-0d90-4920-b7ac-8765c0618f73
c3e05e02-df76-40cc-9a28-fa121b788f00	e183731a-7c2a-48c2-87ed-c7612ca6c4d9
c3e05e02-df76-40cc-9a28-fa121b788f00	ef7361da-59b3-490a-bc79-d75a691c431c
c3e05e02-df76-40cc-9a28-fa121b788f00	3f06e61e-c784-4a0f-80d4-b841f57c3624
c3e05e02-df76-40cc-9a28-fa121b788f00	b2856d53-6e14-4a45-8c4e-e7b4b556ced7
c3e05e02-df76-40cc-9a28-fa121b788f00	1f48fbdb-ccd5-462c-916a-d460ac8176c3
c3e05e02-df76-40cc-9a28-fa121b788f00	f686df0a-276f-421d-97fc-ff015491d68b
c3e05e02-df76-40cc-9a28-fa121b788f00	562c896d-60cf-4dec-adc8-2c90316ce43c
c3e05e02-df76-40cc-9a28-fa121b788f00	105cb99e-121d-4944-97b7-82185ec76613
c3e05e02-df76-40cc-9a28-fa121b788f00	97131927-0af6-4028-8f9e-eda491b06854
c3e05e02-df76-40cc-9a28-fa121b788f00	97f668e1-05a6-437f-9ac2-86408813cb9e
c3e05e02-df76-40cc-9a28-fa121b788f00	db3f838f-56d6-4b71-93eb-1fe7bb89ec7d
c3e05e02-df76-40cc-9a28-fa121b788f00	f84b2140-22d1-4d93-86fc-c09230f223eb
c3e05e02-df76-40cc-9a28-fa121b788f00	022463e8-7cf6-4721-9642-d38bb61df23b
c3e05e02-df76-40cc-9a28-fa121b788f00	7109f721-b0d5-40be-91d8-560e35465db9
c3e05e02-df76-40cc-9a28-fa121b788f00	3d1aaaa7-e61d-4155-8dab-ab08b6e7fa8f
c3e05e02-df76-40cc-9a28-fa121b788f00	73e30d48-7263-4709-9085-b341545887e2
c3e05e02-df76-40cc-9a28-fa121b788f00	02a99492-dac2-479a-9ba8-7ce8c984edf7
c3e05e02-df76-40cc-9a28-fa121b788f00	dd2c9407-c625-4e77-b270-c113c7b882dc
c3e05e02-df76-40cc-9a28-fa121b788f00	774aed88-4d65-4524-8a34-4b13612225b6
c3e05e02-df76-40cc-9a28-fa121b788f00	711e9073-b5c9-4146-a254-0aab65442b04
c3e05e02-df76-40cc-9a28-fa121b788f00	dcda7c07-0e4a-42a4-9e14-57b988fb15fa
c3e05e02-df76-40cc-9a28-fa121b788f00	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
c3e05e02-df76-40cc-9a28-fa121b788f00	bda28a5e-4139-445e-a646-6d64d8afbfb2
c3e05e02-df76-40cc-9a28-fa121b788f00	5e0de847-64ca-4334-a54a-3816dd109d9a
c3e05e02-df76-40cc-9a28-fa121b788f00	5828ade4-3e50-4d79-bd4c-5a18cf2b0079
c3e05e02-df76-40cc-9a28-fa121b788f00	326e87f1-7c70-4ffc-83bc-93fc841ed9f0
c3e05e02-df76-40cc-9a28-fa121b788f00	717a4868-59cd-46e8-adb4-5518edc2bd00
c3e05e02-df76-40cc-9a28-fa121b788f00	3d65d5a5-ea81-49c3-aa2d-591a200cedb6
c3e05e02-df76-40cc-9a28-fa121b788f00	b0958cfe-480c-40af-a52e-fcafa892ce3d
c3e05e02-df76-40cc-9a28-fa121b788f00	3dad9c80-cf11-431e-963f-ee94e40168e6
c3e05e02-df76-40cc-9a28-fa121b788f00	437c5003-1229-4674-8201-3f2aa30480ba
c3e05e02-df76-40cc-9a28-fa121b788f00	205bdde6-1581-413d-8207-e9af498d82fe
c3e05e02-df76-40cc-9a28-fa121b788f00	f95cf918-7c8d-4daf-a4c8-df41496762b9
c3e05e02-df76-40cc-9a28-fa121b788f00	ee0cc14b-b8bf-4159-9a46-fcfe1bb2c0f0
c3e05e02-df76-40cc-9a28-fa121b788f00	96fe5e98-2882-454b-9e9f-809336bb7777
c3e05e02-df76-40cc-9a28-fa121b788f00	0613e47a-09dd-49d9-9234-5dbf6b8440ac
c3e05e02-df76-40cc-9a28-fa121b788f00	b99a0d82-e60f-46f5-b548-acbd8b6be39f
c3e05e02-df76-40cc-9a28-fa121b788f00	865af384-207c-459e-83b7-bc1dea0e7567
c3e05e02-df76-40cc-9a28-fa121b788f00	b44f7ce7-af63-4c56-b8db-89206f69161b
c3e05e02-df76-40cc-9a28-fa121b788f00	9e54741e-3dd5-4c8a-83ba-1c30b7cb8803
c3e05e02-df76-40cc-9a28-fa121b788f00	415953c9-d296-49e8-b65c-77b918fcfc29
87b466d6-0749-4467-9cef-a5d90d6a8a10	ae096584-0d90-4920-b7ac-8765c0618f73
87b466d6-0749-4467-9cef-a5d90d6a8a10	62fa1ade-156d-4ebd-843d-54a4da1d0e85
87b466d6-0749-4467-9cef-a5d90d6a8a10	3dad9c80-cf11-431e-963f-ee94e40168e6
87b466d6-0749-4467-9cef-a5d90d6a8a10	02a99492-dac2-479a-9ba8-7ce8c984edf7
87b466d6-0749-4467-9cef-a5d90d6a8a10	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7
87b466d6-0749-4467-9cef-a5d90d6a8a10	1f48fbdb-ccd5-462c-916a-d460ac8176c3
87b466d6-0749-4467-9cef-a5d90d6a8a10	f95cf918-7c8d-4daf-a4c8-df41496762b9
87b466d6-0749-4467-9cef-a5d90d6a8a10	f686df0a-276f-421d-97fc-ff015491d68b
87b466d6-0749-4467-9cef-a5d90d6a8a10	bda28a5e-4139-445e-a646-6d64d8afbfb2
87b466d6-0749-4467-9cef-a5d90d6a8a10	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
e974f06b-4588-49b7-9233-fa0fe10ccce7	db3f838f-56d6-4b71-93eb-1fe7bb89ec7d
e974f06b-4588-49b7-9233-fa0fe10ccce7	4454655d-8543-4a5c-a9e7-d423a202f490
e974f06b-4588-49b7-9233-fa0fe10ccce7	62fa1ade-156d-4ebd-843d-54a4da1d0e85
e974f06b-4588-49b7-9233-fa0fe10ccce7	d7ad9778-d8b2-4e83-a60c-0517265e3fb6
e974f06b-4588-49b7-9233-fa0fe10ccce7	02a99492-dac2-479a-9ba8-7ce8c984edf7
e974f06b-4588-49b7-9233-fa0fe10ccce7	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7
e974f06b-4588-49b7-9233-fa0fe10ccce7	5e0de847-64ca-4334-a54a-3816dd109d9a
e974f06b-4588-49b7-9233-fa0fe10ccce7	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
e974f06b-4588-49b7-9233-fa0fe10ccce7	bda28a5e-4139-445e-a646-6d64d8afbfb2
e974f06b-4588-49b7-9233-fa0fe10ccce7	dcda7c07-0e4a-42a4-9e14-57b988fb15fa
e974f06b-4588-49b7-9233-fa0fe10ccce7	46d79840-6a69-4ee3-a40b-8c7fa3b649ee
e974f06b-4588-49b7-9233-fa0fe10ccce7	326e87f1-7c70-4ffc-83bc-93fc841ed9f0
e974f06b-4588-49b7-9233-fa0fe10ccce7	82f1b068-a21d-4a3d-8448-bf809dfbb596
e974f06b-4588-49b7-9233-fa0fe10ccce7	cda714a2-0b0a-4ffa-ae1c-eaebee9c8c1b
e974f06b-4588-49b7-9233-fa0fe10ccce7	ae096584-0d90-4920-b7ac-8765c0618f73
e974f06b-4588-49b7-9233-fa0fe10ccce7	3dad9c80-cf11-431e-963f-ee94e40168e6
e974f06b-4588-49b7-9233-fa0fe10ccce7	ef7361da-59b3-490a-bc79-d75a691c431c
e974f06b-4588-49b7-9233-fa0fe10ccce7	437c5003-1229-4674-8201-3f2aa30480ba
e974f06b-4588-49b7-9233-fa0fe10ccce7	1f48fbdb-ccd5-462c-916a-d460ac8176c3
e974f06b-4588-49b7-9233-fa0fe10ccce7	b2856d53-6e14-4a45-8c4e-e7b4b556ced7
e974f06b-4588-49b7-9233-fa0fe10ccce7	04a351a6-563f-4b4f-8e30-5379757fa235
e974f06b-4588-49b7-9233-fa0fe10ccce7	f95cf918-7c8d-4daf-a4c8-df41496762b9
e974f06b-4588-49b7-9233-fa0fe10ccce7	f686df0a-276f-421d-97fc-ff015491d68b
e974f06b-4588-49b7-9233-fa0fe10ccce7	0613e47a-09dd-49d9-9234-5dbf6b8440ac
b33f3527-123a-44dd-a1ff-6a61530b657f	db3f838f-56d6-4b71-93eb-1fe7bb89ec7d
b33f3527-123a-44dd-a1ff-6a61530b657f	4454655d-8543-4a5c-a9e7-d423a202f490
b33f3527-123a-44dd-a1ff-6a61530b657f	62fa1ade-156d-4ebd-843d-54a4da1d0e85
b33f3527-123a-44dd-a1ff-6a61530b657f	02a99492-dac2-479a-9ba8-7ce8c984edf7
b33f3527-123a-44dd-a1ff-6a61530b657f	44e5ed29-0dc4-4084-ad71-ddcb15bd34d7
b33f3527-123a-44dd-a1ff-6a61530b657f	5e0de847-64ca-4334-a54a-3816dd109d9a
b33f3527-123a-44dd-a1ff-6a61530b657f	4e0da50e-6e9e-4d9d-ba2a-ad0995e732d6
b33f3527-123a-44dd-a1ff-6a61530b657f	bda28a5e-4139-445e-a646-6d64d8afbfb2
b33f3527-123a-44dd-a1ff-6a61530b657f	dcda7c07-0e4a-42a4-9e14-57b988fb15fa
b33f3527-123a-44dd-a1ff-6a61530b657f	326e87f1-7c70-4ffc-83bc-93fc841ed9f0
b33f3527-123a-44dd-a1ff-6a61530b657f	82f1b068-a21d-4a3d-8448-bf809dfbb596
b33f3527-123a-44dd-a1ff-6a61530b657f	ae096584-0d90-4920-b7ac-8765c0618f73
b33f3527-123a-44dd-a1ff-6a61530b657f	3dad9c80-cf11-431e-963f-ee94e40168e6
b33f3527-123a-44dd-a1ff-6a61530b657f	ef7361da-59b3-490a-bc79-d75a691c431c
b33f3527-123a-44dd-a1ff-6a61530b657f	437c5003-1229-4674-8201-3f2aa30480ba
b33f3527-123a-44dd-a1ff-6a61530b657f	1f48fbdb-ccd5-462c-916a-d460ac8176c3
b33f3527-123a-44dd-a1ff-6a61530b657f	b2856d53-6e14-4a45-8c4e-e7b4b556ced7
b33f3527-123a-44dd-a1ff-6a61530b657f	f95cf918-7c8d-4daf-a4c8-df41496762b9
b33f3527-123a-44dd-a1ff-6a61530b657f	f686df0a-276f-421d-97fc-ff015491d68b
c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	04a351a6-563f-4b4f-8e30-5379757fa235
c3e05e02-df76-40cc-9a28-fa121b788f00	04a351a6-563f-4b4f-8e30-5379757fa235
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.roles (code, name, description, is_system, id, created_at, updated_at) FROM stdin;
FLAT_OWNER	Flat Owner	Flat Owner — seeded from the NestFlow RBAC matrix	t	c0d4fa09-f0de-4e39-8c4e-45b69fa0b062	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
HOUSEKEEPER	Housekeeping Staff	Housekeeping Staff — seeded from the NestFlow RBAC matrix	t	b3bea2b8-cfb6-4415-8134-c4345971d62b	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
HOUSEKEEPER_ADMIN	Housekeeping Admin	Housekeeping Admin — seeded from the NestFlow RBAC matrix	t	8340a2ac-fa23-4a04-91a8-6a0a5bc1ec6a	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
MAINTENANCE	Maintenance Staff	Maintenance Staff — seeded from the NestFlow RBAC matrix	t	f3278da8-cced-462f-a261-038a3feb440d	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
MAINTENANCE_ADMIN	Maintenance Admin	Maintenance Admin — seeded from the NestFlow RBAC matrix	t	3acd3f0b-a47c-40e9-ad92-a59de64b1311	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
SECURITY	Security Guard	Security Guard — seeded from the NestFlow RBAC matrix	t	be1a0855-760c-4ec8-b1f1-fdd4c9e7abfe	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
SECURITY_ADMIN	Security Admin	Security Admin — seeded from the NestFlow RBAC matrix	t	8ca329d1-040e-4b22-836e-c1eed1d50d02	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
SOCIETY_ADMIN	Society Admin	Society Admin — seeded from the NestFlow RBAC matrix	t	c3e05e02-df76-40cc-9a28-fa121b788f00	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
FLAT_CHILD	Family Member (Restricted)	Family Member (Restricted) — seeded from the NestFlow RBAC matrix	t	87b466d6-0749-4467-9cef-a5d90d6a8a10	2026-08-25 15:52:53.182668+00	2026-08-25 15:52:53.182668+00
FLAT_CO_ADMIN	Flat Co-Admin	Flat Co-Admin — seeded from the NestFlow RBAC matrix	t	e974f06b-4588-49b7-9233-fa0fe10ccce7	2026-08-25 15:52:53.182668+00	2026-08-25 15:52:53.182668+00
FLAT_MEMBER	Family Member	Family Member — seeded from the NestFlow RBAC matrix	t	b33f3527-123a-44dd-a1ff-6a61530b657f	2026-08-25 15:52:53.182668+00	2026-08-25 15:52:53.182668+00
\.


--
-- Data for Name: security_incidents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.security_incidents (title, description, severity, status, location, building_id, flat_id, occurred_at, reported_by, reported_by_name, action_taken, resolved_at, police_reference, people_involved, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: society_settings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.society_settings (id, society_name, registration_number, address_line1, address_line2, city, state, pincode, contact_email, contact_phone, timezone, currency, locale, financial_year_start_month, default_billing_cycle, bill_due_days, late_fee_percent, late_fee_grace_days, created_at, updated_at) FROM stdin;
1	Lake View Heights	\N	Outer Ring Road	\N	Bengaluru	Karnataka	560103	office@lakeview.in	9845067890	Asia/Kolkata	INR	en-IN	4	MONTHLY	15	0.00	0	2026-08-23 07:49:04.975471+00	2026-08-23 07:49:04.975471+00
\.


--
-- Data for Name: theme_settings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.theme_settings (id, theme_mode, primary_color, secondary_color, accent_color, sidebar_color, border_radius, logo_url, updated_by, created_at, updated_at) FROM stdin;
1	dark	#2563EB	#0EA5E9	#8B5CF6	#101828	8	\N	c1f5bc7e-ca93-452a-ac93-502f125e82bf	2026-08-23 07:49:04.975471+00	2026-08-23 07:55:35.658442+00
\.


--
-- Data for Name: user_roles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.user_roles (user_id, role_id, assigned_by, assigned_at) FROM stdin;
c1f5bc7e-ca93-452a-ac93-502f125e82bf	c3e05e02-df76-40cc-9a28-fa121b788f00	\N	2026-08-23 07:49:04.975471+00
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (firebase_uid, email, phone, full_name, avatar_url, is_active, last_login_at, id, created_at, updated_at, banner_url, bio, interests) FROM stdin;
dev-uid-admin@lakeview.in	admin@lakeview.in	9845011111	Priya Nair	\N	t	2026-08-23 08:35:12.357782+00	c1f5bc7e-ca93-452a-ac93-502f125e82bf	2026-08-23 07:49:04.975471+00	2026-08-23 08:35:12.359747+00	\N	\N	[]
\.


--
-- Data for Name: utility_integration_configs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.utility_integration_configs (id, utility_type, mode, adapter, endpoint_url, auth_type, auth_header, auth_secret, webhook_secret, field_mapping, sync_frequency, is_enabled, last_synced_at, last_sync_status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: utility_sync_logs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.utility_sync_logs (id, utility_type, trigger, status, records_received, records_saved, records_skipped, records_failed, error_details, started_at, finished_at) FROM stdin;
\.


--
-- Data for Name: vehicles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.vehicles (flat_id, registration_number, vehicle_type, make, model, color, parking_slot_id, is_active, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: visitors; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.visitors (pass_code, flat_id, visitor_name, visitor_phone, visitor_type, company, purpose, accompanying_count, vehicle_number, status, expected_from, expected_to, approved_by, approved_at, denial_reason, checked_in_at, checked_in_by, checked_out_at, checked_out_by, notes, id, created_at, updated_at, approved_via, confirmed_with) FROM stdin;
\.


--
-- Data for Name: water_readings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.water_readings (flat_id, recorded_by, reading_date, period_key, previous_reading, current_reading, meter_number, remarks, id, created_at, updated_at, source, external_ref) FROM stdin;
\.


--
-- Data for Name: work_schedules; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.work_schedules (department, title, description, area, building_id, recurrence, priority, assigned_to, estimated_cost, vendor_name, vendor_phone, starts_on, next_due_on, ends_on, lead_days, is_active, id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: work_tasks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.work_tasks (department, schedule_id, complaint_id, title, description, area, building_id, status, priority, assigned_to, due_on, started_at, completed_at, completed_by, verified_at, verified_by, completion_notes, actual_cost, vendor_name, id, created_at, updated_at) FROM stdin;
\.


--
-- Name: audit_logs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.audit_logs_id_seq', 5, true);


--
-- Name: complaint_ticket_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.complaint_ticket_seq', 1, false);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: floors block_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.floors
    ADD CONSTRAINT block_number UNIQUE (block_id, number);


--
-- Name: blocks building_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT building_code UNIQUE (building_id, code);


--
-- Name: electricity_readings electricity_flat_date; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.electricity_readings
    ADD CONSTRAINT electricity_flat_date UNIQUE (flat_id, reading_date);


--
-- Name: amenity_bookings no_overlapping_bookings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amenity_bookings
    ADD CONSTRAINT no_overlapping_bookings EXCLUDE USING gist (amenity_id WITH =, tstzrange(starts_at, ends_at, '[)'::text) WITH &&) WHERE ((status = ANY (ARRAY['PENDING'::public.booking_status, 'CONFIRMED'::public.booking_status])));


--
-- Name: notice_reads notice_user; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reads
    ADD CONSTRAINT notice_user UNIQUE (notice_id, user_id);


--
-- Name: flats number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flats
    ADD CONSTRAINT number UNIQUE (building_id, flat_number);


--
-- Name: amenities pk_amenities; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amenities
    ADD CONSTRAINT pk_amenities PRIMARY KEY (id);


--
-- Name: amenity_bookings pk_amenity_bookings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amenity_bookings
    ADD CONSTRAINT pk_amenity_bookings PRIMARY KEY (id);


--
-- Name: audit_logs pk_audit_logs; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT pk_audit_logs PRIMARY KEY (id);


--
-- Name: bill_line_items pk_bill_line_items; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_line_items
    ADD CONSTRAINT pk_bill_line_items PRIMARY KEY (id);


--
-- Name: bill_template_assignments pk_bill_template_assignments; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_assignments
    ADD CONSTRAINT pk_bill_template_assignments PRIMARY KEY (id);


--
-- Name: bill_template_versions pk_bill_template_versions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_versions
    ADD CONSTRAINT pk_bill_template_versions PRIMARY KEY (id);


--
-- Name: bill_templates pk_bill_templates; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_templates
    ADD CONSTRAINT pk_bill_templates PRIMARY KEY (id);


--
-- Name: billing_runs pk_billing_runs; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.billing_runs
    ADD CONSTRAINT pk_billing_runs PRIMARY KEY (id);


--
-- Name: blocks pk_blocks; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT pk_blocks PRIMARY KEY (id);


--
-- Name: buildings pk_buildings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buildings
    ADD CONSTRAINT pk_buildings PRIMARY KEY (id);


--
-- Name: complaint_comments pk_complaint_comments; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.complaint_comments
    ADD CONSTRAINT pk_complaint_comments PRIMARY KEY (id);


--
-- Name: complaints pk_complaints; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.complaints
    ADD CONSTRAINT pk_complaints PRIMARY KEY (id);


--
-- Name: electricity_readings pk_electricity_readings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.electricity_readings
    ADD CONSTRAINT pk_electricity_readings PRIMARY KEY (id);


--
-- Name: family_member_vaccinations pk_family_member_vaccinations; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.family_member_vaccinations
    ADD CONSTRAINT pk_family_member_vaccinations PRIMARY KEY (id);


--
-- Name: family_members pk_family_members; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT pk_family_members PRIMARY KEY (id);


--
-- Name: flat_meters pk_flat_meters; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flat_meters
    ADD CONSTRAINT pk_flat_meters PRIMARY KEY (id);


--
-- Name: flats pk_flats; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flats
    ADD CONSTRAINT pk_flats PRIMARY KEY (id);


--
-- Name: floors pk_floors; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.floors
    ADD CONSTRAINT pk_floors PRIMARY KEY (id);


--
-- Name: gas_readings pk_gas_readings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gas_readings
    ADD CONSTRAINT pk_gas_readings PRIMARY KEY (id);


--
-- Name: maintenance_bills pk_maintenance_bills; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_bills
    ADD CONSTRAINT pk_maintenance_bills PRIMARY KEY (id);


--
-- Name: notice_reads pk_notice_reads; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reads
    ADD CONSTRAINT pk_notice_reads PRIMARY KEY (id);


--
-- Name: notices pk_notices; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notices
    ADD CONSTRAINT pk_notices PRIMARY KEY (id);


--
-- Name: notifications pk_notifications; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT pk_notifications PRIMARY KEY (id);


--
-- Name: parking_slots pk_parking_slots; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parking_slots
    ADD CONSTRAINT pk_parking_slots PRIMARY KEY (id);


--
-- Name: payments pk_payments; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT pk_payments PRIMARY KEY (id);


--
-- Name: permissions pk_permissions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT pk_permissions PRIMARY KEY (id);


--
-- Name: pets pk_pets; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pets
    ADD CONSTRAINT pk_pets PRIMARY KEY (id);


--
-- Name: push_tokens pk_push_tokens; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_tokens
    ADD CONSTRAINT pk_push_tokens PRIMARY KEY (id);


--
-- Name: residents pk_residents; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.residents
    ADD CONSTRAINT pk_residents PRIMARY KEY (id);


--
-- Name: role_permissions pk_role_permissions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT pk_role_permissions PRIMARY KEY (role_id, permission_id);


--
-- Name: roles pk_roles; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT pk_roles PRIMARY KEY (id);


--
-- Name: security_incidents pk_security_incidents; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.security_incidents
    ADD CONSTRAINT pk_security_incidents PRIMARY KEY (id);


--
-- Name: society_settings pk_society_settings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.society_settings
    ADD CONSTRAINT pk_society_settings PRIMARY KEY (id);


--
-- Name: theme_settings pk_theme_settings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.theme_settings
    ADD CONSTRAINT pk_theme_settings PRIMARY KEY (id);


--
-- Name: user_roles pk_user_roles; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT pk_user_roles PRIMARY KEY (user_id, role_id);


--
-- Name: users pk_users; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT pk_users PRIMARY KEY (id);


--
-- Name: utility_integration_configs pk_utility_integration_configs; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.utility_integration_configs
    ADD CONSTRAINT pk_utility_integration_configs PRIMARY KEY (id);


--
-- Name: utility_sync_logs pk_utility_sync_logs; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.utility_sync_logs
    ADD CONSTRAINT pk_utility_sync_logs PRIMARY KEY (id);


--
-- Name: vehicles pk_vehicles; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT pk_vehicles PRIMARY KEY (id);


--
-- Name: visitors pk_visitors; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitors
    ADD CONSTRAINT pk_visitors PRIMARY KEY (id);


--
-- Name: water_readings pk_water_readings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_readings
    ADD CONSTRAINT pk_water_readings PRIMARY KEY (id);


--
-- Name: work_schedules pk_work_schedules; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_schedules
    ADD CONSTRAINT pk_work_schedules PRIMARY KEY (id);


--
-- Name: work_tasks pk_work_tasks; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_tasks
    ADD CONSTRAINT pk_work_tasks PRIMARY KEY (id);


--
-- Name: bill_template_versions template_version; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_versions
    ADD CONSTRAINT template_version UNIQUE (template_id, version_number);


--
-- Name: buildings uq_buildings_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buildings
    ADD CONSTRAINT uq_buildings_code UNIQUE (code);


--
-- Name: complaints uq_complaints_ticket_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.complaints
    ADD CONSTRAINT uq_complaints_ticket_number UNIQUE (ticket_number);


--
-- Name: gas_readings uq_gas_readings_gas_flat_date; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gas_readings
    ADD CONSTRAINT uq_gas_readings_gas_flat_date UNIQUE (flat_id, reading_date);


--
-- Name: maintenance_bills uq_maintenance_bills_bill_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_bills
    ADD CONSTRAINT uq_maintenance_bills_bill_number UNIQUE (bill_number);


--
-- Name: permissions uq_permissions_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT uq_permissions_code UNIQUE (code);


--
-- Name: push_tokens uq_push_tokens_token; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_tokens
    ADD CONSTRAINT uq_push_tokens_token UNIQUE (token);


--
-- Name: roles uq_roles_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT uq_roles_code UNIQUE (code);


--
-- Name: users uq_users_firebase_uid; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uq_users_firebase_uid UNIQUE (firebase_uid);


--
-- Name: utility_integration_configs uq_utility_integration_configs_utility_type; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.utility_integration_configs
    ADD CONSTRAINT uq_utility_integration_configs_utility_type UNIQUE (utility_type);


--
-- Name: flat_meters ux_flat_meters_type_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flat_meters
    ADD CONSTRAINT ux_flat_meters_type_number UNIQUE (utility_type, meter_number);


--
-- Name: water_readings water_flat_date; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_readings
    ADD CONSTRAINT water_flat_date UNIQUE (flat_id, reading_date);


--
-- Name: ix_amenities_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_amenities_active ON public.amenities USING btree (name) WHERE is_active;


--
-- Name: ix_assignments_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_assignments_flat ON public.bill_template_assignments USING btree (flat_id) WHERE (flat_id IS NOT NULL);


--
-- Name: ix_assignments_template; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_assignments_template ON public.bill_template_assignments USING btree (template_id) WHERE is_active;


--
-- Name: ix_audit_logs_action; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_audit_logs_action ON public.audit_logs USING btree (action, created_at DESC);


--
-- Name: ix_audit_logs_actor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_audit_logs_actor ON public.audit_logs USING btree (actor_id, created_at DESC);


--
-- Name: ix_audit_logs_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_audit_logs_created ON public.audit_logs USING btree (created_at DESC);


--
-- Name: ix_bill_template_versions_template; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bill_template_versions_template ON public.bill_template_versions USING btree (template_id, version_number);


--
-- Name: ix_billing_runs_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_billing_runs_status ON public.billing_runs USING btree (status, created_at);


--
-- Name: ix_bills_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bills_due ON public.maintenance_bills USING btree (due_date) WHERE (payment_status = ANY (ARRAY['UNPAID'::public.payment_status, 'PARTIAL'::public.payment_status, 'OVERDUE'::public.payment_status]));


--
-- Name: ix_bills_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bills_flat ON public.maintenance_bills USING btree (flat_id, period_start);


--
-- Name: ix_bills_run; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bills_run ON public.maintenance_bills USING btree (billing_run_id);


--
-- Name: ix_bills_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bills_status ON public.maintenance_bills USING btree (status, payment_status);


--
-- Name: ix_blocks_building; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_blocks_building ON public.blocks USING btree (building_id, sort_order);


--
-- Name: ix_bookings_amenity_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bookings_amenity_date ON public.amenity_bookings USING btree (amenity_id, booking_date);


--
-- Name: ix_bookings_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bookings_flat ON public.amenity_bookings USING btree (flat_id, starts_at);


--
-- Name: ix_bookings_upcoming; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_bookings_upcoming ON public.amenity_bookings USING btree (starts_at) WHERE (status = ANY (ARRAY['PENDING'::public.booking_status, 'CONFIRMED'::public.booking_status]));


--
-- Name: ix_buildings_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_buildings_sort ON public.buildings USING btree (sort_order, name);


--
-- Name: ix_complaint_comments_complaint; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_complaint_comments_complaint ON public.complaint_comments USING btree (complaint_id, created_at);


--
-- Name: ix_complaints_assignee; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_complaints_assignee ON public.complaints USING btree (assigned_to) WHERE (assigned_to IS NOT NULL);


--
-- Name: ix_complaints_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_complaints_category ON public.complaints USING btree (category, created_at);


--
-- Name: ix_complaints_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_complaints_flat ON public.complaints USING btree (flat_id) WHERE (flat_id IS NOT NULL);


--
-- Name: ix_complaints_open_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_complaints_open_due ON public.complaints USING btree (due_by) WHERE (status = ANY (ARRAY['OPEN'::public.complaint_status, 'ACKNOWLEDGED'::public.complaint_status, 'IN_PROGRESS'::public.complaint_status, 'REOPENED'::public.complaint_status]));


--
-- Name: ix_complaints_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_complaints_status ON public.complaints USING btree (status, created_at);


--
-- Name: ix_elec_flat_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_elec_flat_date ON public.electricity_readings USING btree (flat_id, reading_date);


--
-- Name: ix_elec_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_elec_period ON public.electricity_readings USING btree (period_key);


--
-- Name: ix_family_members_resident; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_family_members_resident ON public.family_members USING btree (resident_id);


--
-- Name: ix_family_members_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_family_members_user ON public.family_members USING btree (user_id) WHERE (user_id IS NOT NULL);


--
-- Name: ix_flat_meters_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_flat_meters_flat ON public.flat_meters USING btree (flat_id);


--
-- Name: ix_flats_block; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_flats_block ON public.flats USING btree (block_id) WHERE is_active;


--
-- Name: ix_flats_building; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_flats_building ON public.flats USING btree (building_id) WHERE is_active;


--
-- Name: ix_flats_floor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_flats_floor ON public.flats USING btree (floor_id);


--
-- Name: ix_flats_occupancy; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_flats_occupancy ON public.flats USING btree (occupancy_status) WHERE is_active;


--
-- Name: ix_floors_block; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_floors_block ON public.floors USING btree (block_id, number);


--
-- Name: ix_fm_vaccinations_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_fm_vaccinations_due ON public.family_member_vaccinations USING btree (due_date);


--
-- Name: ix_fm_vaccinations_member; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_fm_vaccinations_member ON public.family_member_vaccinations USING btree (family_member_id);


--
-- Name: ix_gas_flat_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_gas_flat_date ON public.gas_readings USING btree (flat_id, reading_date);


--
-- Name: ix_gas_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_gas_period ON public.gas_readings USING btree (period_key);


--
-- Name: ix_incidents_occurred; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_incidents_occurred ON public.security_incidents USING btree (occurred_at);


--
-- Name: ix_incidents_open; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_incidents_open ON public.security_incidents USING btree (severity) WHERE (status = ANY (ARRAY['REPORTED'::public.incident_status, 'INVESTIGATING'::public.incident_status]));


--
-- Name: ix_incidents_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_incidents_status ON public.security_incidents USING btree (status, occurred_at);


--
-- Name: ix_line_items_bill; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_line_items_bill ON public.bill_line_items USING btree (bill_id, sort_order);


--
-- Name: ix_notice_reads_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notice_reads_user ON public.notice_reads USING btree (user_id);


--
-- Name: ix_notices_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notices_category ON public.notices USING btree (category, created_at);


--
-- Name: ix_notices_pinned; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notices_pinned ON public.notices USING btree (is_pinned, publish_at) WHERE is_published;


--
-- Name: ix_notices_published; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notices_published ON public.notices USING btree (publish_at) WHERE is_published;


--
-- Name: ix_notifications_unread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notifications_unread ON public.notifications USING btree (user_id, created_at) WHERE (NOT is_read);


--
-- Name: ix_notifications_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_notifications_user ON public.notifications USING btree (user_id, created_at);


--
-- Name: ix_parking_available; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parking_available ON public.parking_slots USING btree (slot_type) WHERE ((flat_id IS NULL) AND is_active);


--
-- Name: ix_parking_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parking_flat ON public.parking_slots USING btree (flat_id) WHERE (flat_id IS NOT NULL);


--
-- Name: ix_payments_bill; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_payments_bill ON public.payments USING btree (bill_id);


--
-- Name: ix_payments_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_payments_flat ON public.payments USING btree (flat_id, paid_at);


--
-- Name: ix_permissions_resource; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_permissions_resource ON public.permissions USING btree (resource);


--
-- Name: ix_pets_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_pets_flat ON public.pets USING btree (flat_id) WHERE is_active;


--
-- Name: ix_push_tokens_user_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_push_tokens_user_active ON public.push_tokens USING btree (user_id, is_active);


--
-- Name: ix_residents_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_residents_email ON public.residents USING btree (lower((email)::text));


--
-- Name: ix_residents_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_residents_flat ON public.residents USING btree (flat_id) WHERE is_active;


--
-- Name: ix_residents_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_residents_user ON public.residents USING btree (user_id) WHERE (user_id IS NOT NULL);


--
-- Name: ix_user_roles_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_user_roles_user ON public.user_roles USING btree (user_id);


--
-- Name: ix_users_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_users_active ON public.users USING btree (is_active) WHERE is_active;


--
-- Name: ix_utility_sync_logs_type_started; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_utility_sync_logs_type_started ON public.utility_sync_logs USING btree (utility_type, started_at);


--
-- Name: ix_vehicles_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_vehicles_flat ON public.vehicles USING btree (flat_id) WHERE is_active;


--
-- Name: ix_visitors_expected; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_visitors_expected ON public.visitors USING btree (expected_from) WHERE (status = ANY (ARRAY['EXPECTED'::public.visitor_status, 'APPROVED'::public.visitor_status]));


--
-- Name: ix_visitors_flat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_visitors_flat ON public.visitors USING btree (flat_id, created_at);


--
-- Name: ix_visitors_on_premises; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_visitors_on_premises ON public.visitors USING btree (checked_in_at) WHERE (status = 'CHECKED_IN'::public.visitor_status);


--
-- Name: ix_visitors_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_visitors_status ON public.visitors USING btree (status, created_at);


--
-- Name: ix_water_flat_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_water_flat_date ON public.water_readings USING btree (flat_id, reading_date);


--
-- Name: ix_water_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_water_period ON public.water_readings USING btree (period_key);


--
-- Name: ix_work_schedules_department; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_schedules_department ON public.work_schedules USING btree (department, next_due_on);


--
-- Name: ix_work_schedules_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_schedules_due ON public.work_schedules USING btree (next_due_on) WHERE is_active;


--
-- Name: ix_work_tasks_assignee; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_tasks_assignee ON public.work_tasks USING btree (assigned_to, status) WHERE (assigned_to IS NOT NULL);


--
-- Name: ix_work_tasks_complaint; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_tasks_complaint ON public.work_tasks USING btree (complaint_id) WHERE (complaint_id IS NOT NULL);


--
-- Name: ix_work_tasks_department; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_tasks_department ON public.work_tasks USING btree (department, due_on);


--
-- Name: ix_work_tasks_open; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_tasks_open ON public.work_tasks USING btree (due_on) WHERE (status = ANY (ARRAY['PENDING'::public.task_status, 'IN_PROGRESS'::public.task_status]));


--
-- Name: ux_amenities_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_amenities_name ON public.amenities USING btree (lower((name)::text));


--
-- Name: ux_bill_templates_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_bill_templates_name ON public.bill_templates USING btree (lower((name)::text));


--
-- Name: ux_billing_runs_period; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_billing_runs_period ON public.billing_runs USING btree (template_id, period_key) WHERE (status <> 'FAILED'::public.billing_run_status);


--
-- Name: ux_bills_flat_period; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_bills_flat_period ON public.maintenance_bills USING btree (flat_id, template_id, period_key) WHERE (status <> 'VOID'::public.bill_status);


--
-- Name: ux_family_members_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_family_members_email ON public.family_members USING btree (lower((email)::text)) WHERE ((email IS NOT NULL) AND is_active);


--
-- Name: ux_parking_slot_number; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_parking_slot_number ON public.parking_slots USING btree (upper((slot_number)::text));


--
-- Name: ux_payments_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_payments_provider ON public.payments USING btree (provider, provider_payment_id) WHERE (provider_payment_id IS NOT NULL);


--
-- Name: ux_residents_primary; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_residents_primary ON public.residents USING btree (flat_id) WHERE (is_primary AND is_active);


--
-- Name: ux_users_email_lower; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_users_email_lower ON public.users USING btree (lower((email)::text));


--
-- Name: ux_vehicle_registration; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_vehicle_registration ON public.vehicles USING btree (upper((registration_number)::text)) WHERE is_active;


--
-- Name: ux_visitors_pass_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_visitors_pass_code ON public.visitors USING btree (pass_code) WHERE ((pass_code IS NOT NULL) AND (status = ANY (ARRAY['EXPECTED'::public.visitor_status, 'AWAITING_APPROVAL'::public.visitor_status, 'APPROVED'::public.visitor_status, 'CHECKED_IN'::public.visitor_status])));


--
-- Name: ux_work_tasks_occurrence; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_work_tasks_occurrence ON public.work_tasks USING btree (schedule_id, due_on) WHERE (schedule_id IS NOT NULL);


--
-- Name: maintenance_bills trg_bill_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_bill_guard BEFORE UPDATE ON public.maintenance_bills FOR EACH ROW EXECUTE FUNCTION public.nf_bill_guard();


--
-- Name: maintenance_bills trg_bill_no_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_bill_no_delete BEFORE DELETE ON public.maintenance_bills FOR EACH ROW EXECUTE FUNCTION public.nf_bill_no_delete();


--
-- Name: flats trg_flats_derive_parents; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_flats_derive_parents BEFORE INSERT OR UPDATE OF floor_id ON public.flats FOR EACH ROW EXECUTE FUNCTION public.nf_flat_derive_parents();


--
-- Name: floors trg_floors_recascade_flats; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_floors_recascade_flats AFTER UPDATE OF block_id ON public.floors FOR EACH ROW EXECUTE FUNCTION public.nf_floor_recascade_flats();


--
-- Name: bill_line_items trg_line_item_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_line_item_guard BEFORE DELETE OR UPDATE ON public.bill_line_items FOR EACH ROW EXECUTE FUNCTION public.nf_line_item_guard();


--
-- Name: bill_template_versions trg_template_version_immutable; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_template_version_immutable BEFORE UPDATE ON public.bill_template_versions FOR EACH ROW EXECUTE FUNCTION public.nf_template_version_immutable();


--
-- Name: bill_template_versions trg_template_version_no_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_template_version_no_delete BEFORE DELETE ON public.bill_template_versions FOR EACH ROW EXECUTE FUNCTION public.nf_template_version_no_delete();


--
-- Name: amenities fk_amenities_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amenities
    ADD CONSTRAINT fk_amenities_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE SET NULL;


--
-- Name: amenity_bookings fk_amenity_bookings_amenity_id_amenities; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amenity_bookings
    ADD CONSTRAINT fk_amenity_bookings_amenity_id_amenities FOREIGN KEY (amenity_id) REFERENCES public.amenities(id) ON DELETE CASCADE;


--
-- Name: amenity_bookings fk_amenity_bookings_approved_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amenity_bookings
    ADD CONSTRAINT fk_amenity_bookings_approved_by_users FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: amenity_bookings fk_amenity_bookings_booked_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amenity_bookings
    ADD CONSTRAINT fk_amenity_bookings_booked_by_users FOREIGN KEY (booked_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: amenity_bookings fk_amenity_bookings_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amenity_bookings
    ADD CONSTRAINT fk_amenity_bookings_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: audit_logs fk_audit_logs_actor_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT fk_audit_logs_actor_id_users FOREIGN KEY (actor_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: bill_line_items fk_bill_line_items_bill_id_maintenance_bills; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_line_items
    ADD CONSTRAINT fk_bill_line_items_bill_id_maintenance_bills FOREIGN KEY (bill_id) REFERENCES public.maintenance_bills(id) ON DELETE CASCADE;


--
-- Name: bill_template_assignments fk_bill_template_assignments_block_id_blocks; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_assignments
    ADD CONSTRAINT fk_bill_template_assignments_block_id_blocks FOREIGN KEY (block_id) REFERENCES public.blocks(id) ON DELETE CASCADE;


--
-- Name: bill_template_assignments fk_bill_template_assignments_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_assignments
    ADD CONSTRAINT fk_bill_template_assignments_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE CASCADE;


--
-- Name: bill_template_assignments fk_bill_template_assignments_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_assignments
    ADD CONSTRAINT fk_bill_template_assignments_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: bill_template_assignments fk_bill_template_assignments_template_id_bill_templates; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_assignments
    ADD CONSTRAINT fk_bill_template_assignments_template_id_bill_templates FOREIGN KEY (template_id) REFERENCES public.bill_templates(id) ON DELETE CASCADE;


--
-- Name: bill_template_versions fk_bill_template_versions_created_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_versions
    ADD CONSTRAINT fk_bill_template_versions_created_by_users FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: bill_template_versions fk_bill_template_versions_template_id_bill_templates; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_template_versions
    ADD CONSTRAINT fk_bill_template_versions_template_id_bill_templates FOREIGN KEY (template_id) REFERENCES public.bill_templates(id) ON DELETE CASCADE;


--
-- Name: bill_templates fk_bill_templates_created_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bill_templates
    ADD CONSTRAINT fk_bill_templates_created_by_users FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: billing_runs fk_billing_runs_created_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.billing_runs
    ADD CONSTRAINT fk_billing_runs_created_by_users FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: billing_runs fk_billing_runs_published_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.billing_runs
    ADD CONSTRAINT fk_billing_runs_published_by_users FOREIGN KEY (published_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: billing_runs fk_billing_runs_template_id_bill_templates; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.billing_runs
    ADD CONSTRAINT fk_billing_runs_template_id_bill_templates FOREIGN KEY (template_id) REFERENCES public.bill_templates(id) ON DELETE RESTRICT;


--
-- Name: billing_runs fk_billing_runs_template_version_id_bill_template_versions; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.billing_runs
    ADD CONSTRAINT fk_billing_runs_template_version_id_bill_template_versions FOREIGN KEY (template_version_id) REFERENCES public.bill_template_versions(id) ON DELETE RESTRICT;


--
-- Name: blocks fk_blocks_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT fk_blocks_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE CASCADE;


--
-- Name: complaint_comments fk_complaint_comments_author_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.complaint_comments
    ADD CONSTRAINT fk_complaint_comments_author_id_users FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: complaint_comments fk_complaint_comments_complaint_id_complaints; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.complaint_comments
    ADD CONSTRAINT fk_complaint_comments_complaint_id_complaints FOREIGN KEY (complaint_id) REFERENCES public.complaints(id) ON DELETE CASCADE;


--
-- Name: complaints fk_complaints_assigned_to_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.complaints
    ADD CONSTRAINT fk_complaints_assigned_to_users FOREIGN KEY (assigned_to) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: complaints fk_complaints_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.complaints
    ADD CONSTRAINT fk_complaints_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE SET NULL;


--
-- Name: complaints fk_complaints_raised_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.complaints
    ADD CONSTRAINT fk_complaints_raised_by_users FOREIGN KEY (raised_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: electricity_readings fk_electricity_readings_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.electricity_readings
    ADD CONSTRAINT fk_electricity_readings_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: electricity_readings fk_electricity_readings_recorded_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.electricity_readings
    ADD CONSTRAINT fk_electricity_readings_recorded_by_users FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: family_member_vaccinations fk_family_member_vaccinations_family_member_id_family_members; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.family_member_vaccinations
    ADD CONSTRAINT fk_family_member_vaccinations_family_member_id_family_members FOREIGN KEY (family_member_id) REFERENCES public.family_members(id) ON DELETE CASCADE;


--
-- Name: family_members fk_family_members_resident_id_residents; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT fk_family_members_resident_id_residents FOREIGN KEY (resident_id) REFERENCES public.residents(id) ON DELETE CASCADE;


--
-- Name: family_members fk_family_members_user_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.family_members
    ADD CONSTRAINT fk_family_members_user_id_users FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: flat_meters fk_flat_meters_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flat_meters
    ADD CONSTRAINT fk_flat_meters_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: flats fk_flats_block_id_blocks; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flats
    ADD CONSTRAINT fk_flats_block_id_blocks FOREIGN KEY (block_id) REFERENCES public.blocks(id) ON DELETE CASCADE;


--
-- Name: flats fk_flats_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flats
    ADD CONSTRAINT fk_flats_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE CASCADE;


--
-- Name: flats fk_flats_floor_id_floors; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.flats
    ADD CONSTRAINT fk_flats_floor_id_floors FOREIGN KEY (floor_id) REFERENCES public.floors(id) ON DELETE CASCADE;


--
-- Name: floors fk_floors_block_id_blocks; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.floors
    ADD CONSTRAINT fk_floors_block_id_blocks FOREIGN KEY (block_id) REFERENCES public.blocks(id) ON DELETE CASCADE;


--
-- Name: gas_readings fk_gas_readings_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gas_readings
    ADD CONSTRAINT fk_gas_readings_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: gas_readings fk_gas_readings_recorded_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gas_readings
    ADD CONSTRAINT fk_gas_readings_recorded_by_users FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: maintenance_bills fk_maintenance_bills_billing_run_id_billing_runs; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_bills
    ADD CONSTRAINT fk_maintenance_bills_billing_run_id_billing_runs FOREIGN KEY (billing_run_id) REFERENCES public.billing_runs(id) ON DELETE CASCADE;


--
-- Name: maintenance_bills fk_maintenance_bills_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_bills
    ADD CONSTRAINT fk_maintenance_bills_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE RESTRICT;


--
-- Name: maintenance_bills fk_maintenance_bills_template_id_bill_templates; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_bills
    ADD CONSTRAINT fk_maintenance_bills_template_id_bill_templates FOREIGN KEY (template_id) REFERENCES public.bill_templates(id) ON DELETE RESTRICT;


--
-- Name: maintenance_bills fk_maintenance_bills_template_version_id_bill_template_versions; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_bills
    ADD CONSTRAINT fk_maintenance_bills_template_version_id_bill_template_versions FOREIGN KEY (template_version_id) REFERENCES public.bill_template_versions(id) ON DELETE RESTRICT;


--
-- Name: notice_reads fk_notice_reads_notice_id_notices; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reads
    ADD CONSTRAINT fk_notice_reads_notice_id_notices FOREIGN KEY (notice_id) REFERENCES public.notices(id) ON DELETE CASCADE;


--
-- Name: notice_reads fk_notice_reads_user_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice_reads
    ADD CONSTRAINT fk_notice_reads_user_id_users FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: notices fk_notices_author_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notices
    ADD CONSTRAINT fk_notices_author_id_users FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: notices fk_notices_block_id_blocks; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notices
    ADD CONSTRAINT fk_notices_block_id_blocks FOREIGN KEY (block_id) REFERENCES public.blocks(id) ON DELETE CASCADE;


--
-- Name: notices fk_notices_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notices
    ADD CONSTRAINT fk_notices_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE CASCADE;


--
-- Name: notifications fk_notifications_user_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT fk_notifications_user_id_users FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: parking_slots fk_parking_slots_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parking_slots
    ADD CONSTRAINT fk_parking_slots_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE SET NULL;


--
-- Name: parking_slots fk_parking_slots_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parking_slots
    ADD CONSTRAINT fk_parking_slots_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE SET NULL;


--
-- Name: payments fk_payments_bill_id_maintenance_bills; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT fk_payments_bill_id_maintenance_bills FOREIGN KEY (bill_id) REFERENCES public.maintenance_bills(id) ON DELETE SET NULL;


--
-- Name: payments fk_payments_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT fk_payments_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE RESTRICT;


--
-- Name: payments fk_payments_recorded_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT fk_payments_recorded_by_users FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: pets fk_pets_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pets
    ADD CONSTRAINT fk_pets_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: push_tokens fk_push_tokens_user_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_tokens
    ADD CONSTRAINT fk_push_tokens_user_id_users FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: residents fk_residents_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.residents
    ADD CONSTRAINT fk_residents_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: residents fk_residents_user_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.residents
    ADD CONSTRAINT fk_residents_user_id_users FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: role_permissions fk_role_permissions_permission_id_permissions; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT fk_role_permissions_permission_id_permissions FOREIGN KEY (permission_id) REFERENCES public.permissions(id) ON DELETE CASCADE;


--
-- Name: role_permissions fk_role_permissions_role_id_roles; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT fk_role_permissions_role_id_roles FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;


--
-- Name: security_incidents fk_security_incidents_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.security_incidents
    ADD CONSTRAINT fk_security_incidents_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE SET NULL;


--
-- Name: security_incidents fk_security_incidents_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.security_incidents
    ADD CONSTRAINT fk_security_incidents_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE SET NULL;


--
-- Name: security_incidents fk_security_incidents_reported_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.security_incidents
    ADD CONSTRAINT fk_security_incidents_reported_by_users FOREIGN KEY (reported_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: theme_settings fk_theme_settings_updated_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.theme_settings
    ADD CONSTRAINT fk_theme_settings_updated_by_users FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: user_roles fk_user_roles_assigned_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT fk_user_roles_assigned_by_users FOREIGN KEY (assigned_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: user_roles fk_user_roles_role_id_roles; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT fk_user_roles_role_id_roles FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;


--
-- Name: user_roles fk_user_roles_user_id_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT fk_user_roles_user_id_users FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: vehicles fk_vehicles_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT fk_vehicles_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: vehicles fk_vehicles_parking_slot_id_parking_slots; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT fk_vehicles_parking_slot_id_parking_slots FOREIGN KEY (parking_slot_id) REFERENCES public.parking_slots(id) ON DELETE SET NULL;


--
-- Name: visitors fk_visitors_approved_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitors
    ADD CONSTRAINT fk_visitors_approved_by_users FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: visitors fk_visitors_checked_in_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitors
    ADD CONSTRAINT fk_visitors_checked_in_by_users FOREIGN KEY (checked_in_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: visitors fk_visitors_checked_out_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitors
    ADD CONSTRAINT fk_visitors_checked_out_by_users FOREIGN KEY (checked_out_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: visitors fk_visitors_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitors
    ADD CONSTRAINT fk_visitors_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: water_readings fk_water_readings_flat_id_flats; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_readings
    ADD CONSTRAINT fk_water_readings_flat_id_flats FOREIGN KEY (flat_id) REFERENCES public.flats(id) ON DELETE CASCADE;


--
-- Name: water_readings fk_water_readings_recorded_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.water_readings
    ADD CONSTRAINT fk_water_readings_recorded_by_users FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: work_schedules fk_work_schedules_assigned_to_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_schedules
    ADD CONSTRAINT fk_work_schedules_assigned_to_users FOREIGN KEY (assigned_to) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: work_schedules fk_work_schedules_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_schedules
    ADD CONSTRAINT fk_work_schedules_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE SET NULL;


--
-- Name: work_tasks fk_work_tasks_assigned_to_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_tasks
    ADD CONSTRAINT fk_work_tasks_assigned_to_users FOREIGN KEY (assigned_to) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: work_tasks fk_work_tasks_building_id_buildings; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_tasks
    ADD CONSTRAINT fk_work_tasks_building_id_buildings FOREIGN KEY (building_id) REFERENCES public.buildings(id) ON DELETE SET NULL;


--
-- Name: work_tasks fk_work_tasks_complaint_id_complaints; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_tasks
    ADD CONSTRAINT fk_work_tasks_complaint_id_complaints FOREIGN KEY (complaint_id) REFERENCES public.complaints(id) ON DELETE SET NULL;


--
-- Name: work_tasks fk_work_tasks_completed_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_tasks
    ADD CONSTRAINT fk_work_tasks_completed_by_users FOREIGN KEY (completed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: work_tasks fk_work_tasks_schedule_id_work_schedules; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_tasks
    ADD CONSTRAINT fk_work_tasks_schedule_id_work_schedules FOREIGN KEY (schedule_id) REFERENCES public.work_schedules(id) ON DELETE SET NULL;


--
-- Name: work_tasks fk_work_tasks_verified_by_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_tasks
    ADD CONSTRAINT fk_work_tasks_verified_by_users FOREIGN KEY (verified_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict 6syMPhEvyarTR2B2jyejjYCK0Y0kaQuLpKkiRkXuNpZbI3yziyBq9Ec0vuUxnhF

