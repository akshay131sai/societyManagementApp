--
-- PostgreSQL database dump
--

\restrict Ng4iMbXdSSYcIlhZfki5FJSPdRLapez4djvmtydso1KlwRSyb1E2wVDkN7W2ZJ1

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

ALTER TABLE IF EXISTS ONLY public.subscriptions DROP CONSTRAINT IF EXISTS fk_subscriptions_society_id_societies;
ALTER TABLE IF EXISTS ONLY public.subscriptions DROP CONSTRAINT IF EXISTS fk_subscriptions_plan_id_subscription_plans;
ALTER TABLE IF EXISTS ONLY public.subscriptions DROP CONSTRAINT IF EXISTS fk_subscriptions_created_by_platform_users;
ALTER TABLE IF EXISTS ONLY public.society_admin_assignments DROP CONSTRAINT IF EXISTS fk_society_admin_assignments_society_id_societies;
ALTER TABLE IF EXISTS ONLY public.society_admin_assignments DROP CONSTRAINT IF EXISTS fk_society_admin_assignments_revoked_by_platform_users;
ALTER TABLE IF EXISTS ONLY public.society_admin_assignments DROP CONSTRAINT IF EXISTS fk_society_admin_assignments_platform_user_id_platform_users;
ALTER TABLE IF EXISTS ONLY public.society_admin_assignments DROP CONSTRAINT IF EXISTS fk_society_admin_assignments_assigned_by_platform_users;
ALTER TABLE IF EXISTS ONLY public.refresh_tokens DROP CONSTRAINT IF EXISTS fk_refresh_tokens_platform_user_id_platform_users;
ALTER TABLE IF EXISTS ONLY public.platform_users DROP CONSTRAINT IF EXISTS fk_platform_users_society_id_societies;
ALTER TABLE IF EXISTS ONLY public.platform_audit_logs DROP CONSTRAINT IF EXISTS fk_platform_audit_logs_society_id_societies;
ALTER TABLE IF EXISTS ONLY public.platform_audit_logs DROP CONSTRAINT IF EXISTS fk_platform_audit_logs_actor_id_platform_users;
ALTER TABLE IF EXISTS ONLY public.database_registry DROP CONSTRAINT IF EXISTS fk_database_registry_society_id_societies;
DROP INDEX IF EXISTS public.ux_subscriptions_current;
DROP INDEX IF EXISTS public.ux_society_admin_active;
DROP INDEX IF EXISTS public.ux_platform_users_society_email;
DROP INDEX IF EXISTS public.ix_subscriptions_expiry;
DROP INDEX IF EXISTS public.ix_societies_status_active;
DROP INDEX IF EXISTS public.ix_societies_status;
DROP INDEX IF EXISTS public.ix_refresh_tokens_user;
DROP INDEX IF EXISTS public.ix_refresh_tokens_family;
DROP INDEX IF EXISTS public.ix_platform_users_society;
DROP INDEX IF EXISTS public.ix_platform_users_firebase_uid;
DROP INDEX IF EXISTS public.ix_platform_users_email_lower;
DROP INDEX IF EXISTS public.ix_platform_audit_society;
DROP INDEX IF EXISTS public.ix_platform_audit_created;
DROP INDEX IF EXISTS public.ix_platform_audit_actor;
DROP INDEX IF EXISTS public.ix_platform_audit_action;
ALTER TABLE IF EXISTS ONLY public.subscription_plans DROP CONSTRAINT IF EXISTS uq_subscription_plans_name;
ALTER TABLE IF EXISTS ONLY public.subscription_plans DROP CONSTRAINT IF EXISTS uq_subscription_plans_code;
ALTER TABLE IF EXISTS ONLY public.societies DROP CONSTRAINT IF EXISTS uq_societies_slug;
ALTER TABLE IF EXISTS ONLY public.database_registry DROP CONSTRAINT IF EXISTS uq_database_registry_society_id;
ALTER TABLE IF EXISTS ONLY public.database_registry DROP CONSTRAINT IF EXISTS uq_database_registry_sequence_number;
ALTER TABLE IF EXISTS ONLY public.database_registry DROP CONSTRAINT IF EXISTS uq_database_registry_database_name;
ALTER TABLE IF EXISTS ONLY public.subscriptions DROP CONSTRAINT IF EXISTS pk_subscriptions;
ALTER TABLE IF EXISTS ONLY public.subscription_plans DROP CONSTRAINT IF EXISTS pk_subscription_plans;
ALTER TABLE IF EXISTS ONLY public.society_admin_assignments DROP CONSTRAINT IF EXISTS pk_society_admin_assignments;
ALTER TABLE IF EXISTS ONLY public.societies DROP CONSTRAINT IF EXISTS pk_societies;
ALTER TABLE IF EXISTS ONLY public.refresh_tokens DROP CONSTRAINT IF EXISTS pk_refresh_tokens;
ALTER TABLE IF EXISTS ONLY public.platform_users DROP CONSTRAINT IF EXISTS pk_platform_users;
ALTER TABLE IF EXISTS ONLY public.platform_audit_logs DROP CONSTRAINT IF EXISTS pk_platform_audit_logs;
ALTER TABLE IF EXISTS ONLY public.database_registry DROP CONSTRAINT IF EXISTS pk_database_registry;
ALTER TABLE IF EXISTS ONLY public.alembic_version DROP CONSTRAINT IF EXISTS alembic_version_pkc;
ALTER TABLE IF EXISTS public.platform_audit_logs ALTER COLUMN id DROP DEFAULT;
DROP TABLE IF EXISTS public.subscriptions;
DROP TABLE IF EXISTS public.subscription_plans;
DROP SEQUENCE IF EXISTS public.society_db_seq;
DROP TABLE IF EXISTS public.society_admin_assignments;
DROP TABLE IF EXISTS public.societies;
DROP TABLE IF EXISTS public.refresh_tokens;
DROP TABLE IF EXISTS public.platform_users;
DROP SEQUENCE IF EXISTS public.platform_audit_logs_id_seq;
DROP TABLE IF EXISTS public.platform_audit_logs;
DROP TABLE IF EXISTS public.database_registry;
DROP TABLE IF EXISTS public.alembic_version;
DROP TYPE IF EXISTS public.subscription_status;
DROP TYPE IF EXISTS public.society_status;
DROP TYPE IF EXISTS public.provisioning_state;
DROP TYPE IF EXISTS public.billing_cycle;
--
-- Name: billing_cycle; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.billing_cycle AS ENUM (
    'MONTHLY',
    'QUARTERLY',
    'HALF_YEARLY',
    'YEARLY'
);


--
-- Name: provisioning_state; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.provisioning_state AS ENUM (
    'PENDING',
    'DATABASE_CREATED',
    'MIGRATED',
    'SEEDED',
    'COMPLETED',
    'FAILED'
);


--
-- Name: society_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.society_status AS ENUM (
    'PROVISIONING',
    'PROVISIONING_FAILED',
    'ACTIVE',
    'LOCKED',
    'SUSPENDED',
    'ARCHIVED'
);


--
-- Name: subscription_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.subscription_status AS ENUM (
    'TRIAL',
    'ACTIVE',
    'EXPIRED',
    'CANCELLED',
    'SUSPENDED'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


--
-- Name: database_registry; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.database_registry (
    society_id uuid NOT NULL,
    database_name character varying(80) NOT NULL,
    sequence_number integer NOT NULL,
    host character varying(255) NOT NULL,
    port integer DEFAULT 5432 NOT NULL,
    provisioning_state public.provisioning_state DEFAULT 'PENDING'::public.provisioning_state NOT NULL,
    provisioning_error text,
    provisioning_step character varying(80),
    alembic_revision character varying(64),
    migrated_at timestamp with time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_database_registry_database_name_format CHECK (((database_name)::text ~ '^nestflow_society_[0-9]{4,10}$'::text))
);


--
-- Name: platform_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.platform_audit_logs (
    id bigint NOT NULL,
    request_id character varying(40),
    action character varying(80) NOT NULL,
    actor_id uuid,
    actor_email character varying(255),
    society_id uuid,
    target_type character varying(60),
    target_id character varying(80),
    changes jsonb,
    ip_address inet,
    user_agent text,
    status character varying(20) DEFAULT 'SUCCESS'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: platform_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.platform_audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: platform_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.platform_audit_logs_id_seq OWNED BY public.platform_audit_logs.id;


--
-- Name: platform_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.platform_users (
    firebase_uid character varying(128) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(10),
    display_name character varying(150) NOT NULL,
    is_super_admin boolean DEFAULT false NOT NULL,
    society_id uuid,
    tenant_user_id uuid,
    is_active boolean DEFAULT true NOT NULL,
    last_login_at timestamp with time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    password_hash character varying(255),
    password_changed_at timestamp with time zone,
    CONSTRAINT ck_platform_users_phone_format CHECK (((phone IS NULL) OR ((phone)::text ~ '^[6-9][0-9]{9}$'::text))),
    CONSTRAINT ck_platform_users_scope CHECK (((is_super_admin AND (society_id IS NULL)) OR ((NOT is_super_admin) AND (society_id IS NOT NULL))))
);


--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refresh_tokens (
    id uuid NOT NULL,
    platform_user_id uuid NOT NULL,
    family_id uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    replaced_by uuid,
    ip_address character varying(64),
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: societies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.societies (
    name character varying(200) NOT NULL,
    slug character varying(80) NOT NULL,
    registration_number character varying(100),
    address_line1 character varying(255),
    address_line2 character varying(255),
    city character varying(100) NOT NULL,
    state character varying(100) NOT NULL,
    pincode character varying(6) NOT NULL,
    contact_email character varying(255) NOT NULL,
    contact_phone character varying(10) NOT NULL,
    timezone character varying(64) DEFAULT 'Asia/Kolkata'::character varying NOT NULL,
    status public.society_status DEFAULT 'PROVISIONING'::public.society_status NOT NULL,
    total_flats integer DEFAULT 0 NOT NULL,
    locked_at timestamp with time zone,
    locked_reason text,
    archived_at timestamp with time zone,
    created_by uuid,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    water_auto_sync_enabled boolean DEFAULT false NOT NULL,
    electricity_auto_sync_enabled boolean DEFAULT false NOT NULL,
    gas_auto_sync_enabled boolean DEFAULT false NOT NULL,
    CONSTRAINT ck_societies_phone_format CHECK (((contact_phone)::text ~ '^[6-9][0-9]{9}$'::text)),
    CONSTRAINT ck_societies_pincode_format CHECK (((pincode)::text ~ '^[1-9][0-9]{5}$'::text)),
    CONSTRAINT ck_societies_slug_format CHECK (((slug)::text ~ '^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$'::text))
);


--
-- Name: society_admin_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.society_admin_assignments (
    society_id uuid NOT NULL,
    platform_user_id uuid NOT NULL,
    assigned_by uuid,
    assigned_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    revoked_by uuid,
    revoked_reason text,
    is_active boolean DEFAULT true NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: society_db_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.society_db_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: subscription_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscription_plans (
    name character varying(100) NOT NULL,
    code character varying(50) NOT NULL,
    description text,
    price numeric(12,2) NOT NULL,
    billing_cycle public.billing_cycle NOT NULL,
    max_flats integer,
    max_users integer,
    features jsonb DEFAULT '{}'::jsonb NOT NULL,
    trial_days integer DEFAULT 14 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_subscription_plans_max_flats_positive CHECK (((max_flats IS NULL) OR (max_flats > 0))),
    CONSTRAINT ck_subscription_plans_max_users_positive CHECK (((max_users IS NULL) OR (max_users > 0))),
    CONSTRAINT ck_subscription_plans_price_non_negative CHECK ((price >= (0)::numeric)),
    CONSTRAINT ck_subscription_plans_trial_days_non_negative CHECK ((trial_days >= 0))
);


--
-- Name: subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscriptions (
    society_id uuid NOT NULL,
    plan_id uuid NOT NULL,
    status public.subscription_status NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    is_current boolean DEFAULT true NOT NULL,
    price_snapshot numeric(12,2) NOT NULL,
    max_flats_snapshot integer,
    max_users_snapshot integer,
    cancelled_at timestamp with time zone,
    cancellation_reason text,
    notes text,
    created_by uuid,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_subscriptions_date_order CHECK ((end_date >= start_date))
);


--
-- Name: platform_audit_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.platform_audit_logs_id_seq'::regclass);


--
-- Data for Name: alembic_version; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.alembic_version (version_num) FROM stdin;
8f3d2c6a1b57
\.


--
-- Data for Name: database_registry; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.database_registry (society_id, database_name, sequence_number, host, port, provisioning_state, provisioning_error, provisioning_step, alembic_revision, migrated_at, id, created_at, updated_at) FROM stdin;
23218715-2d7a-485c-b04f-63cee77d76c4	nestflow_society_0002	2	localhost	5433	COMPLETED	\N	\N	c4d5e6f7a8b9	2026-08-23 07:50:40.784519+00	5f452457-0840-49f0-a8b8-9c5cf30c4912	2026-08-23 07:50:40.662701+00	2026-12-27 10:04:15.025502+00
04ad0965-7713-414b-93c9-428d3ab1b0f7	nestflow_society_0001	1	localhost	5433	COMPLETED	\N	\N	c4d5e6f7a8b9	2026-08-23 07:50:40.374287+00	b7f2e8f6-3c11-48d1-9a8a-a4e5c3e781c1	2026-08-23 07:50:40.106225+00	2026-12-27 10:04:15.025502+00
\.


--
-- Data for Name: platform_audit_logs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.platform_audit_logs (id, request_id, action, actor_id, actor_email, society_id, target_type, target_id, changes, ip_address, user_agent, status, created_at) FROM stdin;
3	1269827fdb1349d6	SOCIETY_PROVISIONED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	society	04ad0965-7713-414b-93c9-428d3ab1b0f7	{"after": {"name": "Green Valley Residency", "slug": "green-valley-residency", "database": "nestflow_society_0001", "admin_email": "admin@greenvalley.in"}}	\N	\N	SUCCESS	2026-08-23 07:50:40.58349+00
4	4049d8ffa2234650	SOCIETY_PROVISIONED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	23218715-2d7a-485c-b04f-63cee77d76c4	society	23218715-2d7a-485c-b04f-63cee77d76c4	{"after": {"name": "Lake View Heights", "slug": "lake-view-heights", "database": "nestflow_society_0002", "admin_email": "admin@lakeview.in"}}	\N	\N	SUCCESS	2026-08-23 07:50:40.913481+00
5	473140648bdb4677	SUBSCRIPTION_SUSPENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	955f7b5a-2aba-4043-be2d-6faa9c995300	{"after": {"reason": "Non-payment", "status": "SUSPENDED"}}	\N	\N	SUCCESS	2026-08-23 07:56:20.292738+00
6	a64a2d5efd0447e0	SUBSCRIPTION_EXTENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	955f7b5a-2aba-4043-be2d-6faa9c995300	{"after": {"end_date": "2026-10-06"}, "before": {"end_date": "2026-09-06"}}	\N	\N	SUCCESS	2026-08-23 07:56:20.647611+00
7	688006abbebc4c2b	SOCIETY_LOCKED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	society	04ad0965-7713-414b-93c9-428d3ab1b0f7	{"after": {"reason": "Suspected misuse pending review", "status": "LOCKED"}}	\N	\N	SUCCESS	2026-08-23 07:56:20.909757+00
8	c8f76b26c3374fea	SOCIETY_UNLOCKED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	society	04ad0965-7713-414b-93c9-428d3ab1b0f7	{"after": {"status": "ACTIVE"}}	\N	\N	SUCCESS	2026-08-23 07:56:21.273061+00
245	776fb556a68441f2	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:15:35.450534+00
251	4efea61dc59c4341	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:26:47.556897+00
93	a81b1b87035d4c35	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:12:43.504852+00
94	863d97a65ce9404b	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:13:06.153321+00
253	b6fd07b8c0364918	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:27:32.342936+00
458	d215f76635764358	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-25 19:20:38.155743+00
459	e332e256ca8f4c87	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	curl/8.12.1	SUCCESS	2026-09-14 05:21:41.477862+00
460	f985879c82a04489	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Python-urllib/3.14	SUCCESS	2026-09-14 05:21:55.246037+00
461	05b5e571ad3b4539	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Python-urllib/3.14	SUCCESS	2026-09-14 05:22:09.251952+00
462	5df8d629efb64848	PLAN_CREATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	6292bd76-dccf-4cc1-96d7-5dcac3c8dffa	{"after": {"code": "HARNESS92CB", "price": "1250.00"}}	\N	\N	SUCCESS	2026-09-14 05:22:09.359338+00
464	8fcc05a796f4477d	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	23218715-2d7a-485c-b04f-63cee77d76c4	society	23218715-2d7a-485c-b04f-63cee77d76c4	{"after": {"city": "Pune"}, "before": {"city": "Bengaluru"}}	\N	\N	SUCCESS	2026-09-14 05:22:09.519083+00
467	2f47bcb2ea074eff	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	9a938826-5f83-497a-8d48-3b592c50e0d2	{"after": {"name": "Screen Plan v2", "price": "1099.00", "max_flats": 300, "sort_order": 51, "trial_days": 7, "description": "d2"}, "before": {"name": "Screen Plan", "price": "999.00", "max_flats": null, "sort_order": 50, "trial_days": 14, "description": "d"}}	\N	\N	SUCCESS	2026-09-14 05:31:50.288386+00
471	8486ff2838fd4778	SUBSCRIPTION_EXTENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	a6762302-452d-407f-9c17-02d9c18617dd	{"after": {"end_date": "2027-12-13"}, "before": {"end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:31:50.492248+00
472	ef1224e46bc94379	SUBSCRIPTION_EXTENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	a6762302-452d-407f-9c17-02d9c18617dd	{"after": {"end_date": "2028-11-22"}, "before": {"end_date": "2027-12-13"}}	\N	\N	SUCCESS	2026-09-14 05:31:50.530791+00
474	ea6d3c7484724b40	SUBSCRIPTION_ASSIGNED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	10b6cf2d-6991-4a15-88c7-c9aa7ea07cae	{"after": {"plan": "TEST_PLAN", "status": "ACTIVE", "end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:31:50.581978+00
475	db681622371248e5	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Python-urllib/3.14	SUCCESS	2026-09-14 05:40:26.303115+00
476	96ed606f77304a5f	PLAN_CREATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	57d2f465-6534-47e8-952b-45c4e0d88dec	{"after": {"code": "HARNESS857E", "price": "1250.00"}}	\N	\N	SUCCESS	2026-09-14 05:40:26.377692+00
477	5edf479df34846ad	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	23218715-2d7a-485c-b04f-63cee77d76c4	society	23218715-2d7a-485c-b04f-63cee77d76c4	{"after": {}, "before": {}}	\N	\N	SUCCESS	2026-09-14 05:40:26.445931+00
478	c4a323ff62774d09	PLAN_CREATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	fb709927-3da5-4b2b-919e-76ce28ac8e83	{"after": {"code": "SCRC10F6", "price": "999.00"}}	\N	\N	SUCCESS	2026-09-14 05:40:26.837667+00
483	c4a8b86e17574ce0	SUBSCRIPTION_EXTENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	dd64b796-51be-4a38-978d-500b15e64826	{"after": {"end_date": "2028-11-22"}, "before": {"end_date": "2027-12-13"}}	\N	\N	SUCCESS	2026-09-14 05:40:27.059337+00
484	50724026cf89419f	SUBSCRIPTION_SUSPENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	dd64b796-51be-4a38-978d-500b15e64826	{"after": {"reason": "harness check", "status": "SUSPENDED"}}	\N	\N	SUCCESS	2026-09-14 05:40:27.093393+00
485	7af02bbbd0d945dc	SUBSCRIPTION_ASSIGNED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	1a44fadc-5e53-42ec-9e67-638797b4a93b	{"after": {"plan": "TEST_PLAN", "status": "ACTIVE", "end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:40:27.125149+00
486	1f4cb27b9d594cf4	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Python-urllib/3.14	SUCCESS	2026-09-14 05:40:37.880369+00
591	6e56bc42dfa9437e	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-23 16:29:06.737212+00
29	1d822933432f42ec	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:27:54.511777+00
30	45ab41a039484e41	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:28:01.471817+00
31	59a0b70da13e4757	LOGIN_SUCCESS	9dad3eb1-9c2b-4eab-a824-5b5188dd447e	admin@lakeview.in	23218715-2d7a-485c-b04f-63cee77d76c4	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:28:12.002593+00
32	ff7527c97dcc4016	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:28:13.882486+00
33	acab08443af44b28	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:28:17.361934+00
315	2e6474ab72824fbd	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-25 18:13:42.864597+00
95	ecf51ba13c54442b	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:13:15.771242+00
105	ea10bec5dbc6429e	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:21:06.669074+00
107	004a2bac39764c14	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:21:39.60616+00
174	01e8b5f2ab1f41a9	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 10:32:36.163707+00
177	2ae32b3a6e904d6b	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 10:35:08.772479+00
456	2e74a717be4e4c29	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-25 19:09:46.893546+00
43	e4f2075ba13b4d6a	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:32:01.307647+00
44	2d3ca6493e234a41	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:32:07.940797+00
45	513b7cfd10df42f5	LOGIN_SUCCESS	9dad3eb1-9c2b-4eab-a824-5b5188dd447e	admin@lakeview.in	23218715-2d7a-485c-b04f-63cee77d76c4	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:32:18.495555+00
46	0e969dde83c14b1c	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:32:20.41893+00
47	c653c1b9cc704979	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:32:23.954975+00
48	2286b84c9dce4cc3	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:32:57.624063+00
49	59fd74dc1b3f4d6e	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:34:32.63543+00
50	5488dd9e0b224025	LOGIN_SUCCESS	9dad3eb1-9c2b-4eab-a824-5b5188dd447e	admin@lakeview.in	23218715-2d7a-485c-b04f-63cee77d76c4	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:35:12.319143+00
51	86f48f403a544f3e	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:35:43.666137+00
52	051498c3324c4f07	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:36:16.630077+00
463	8ad1da77327040d0	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	6292bd76-dccf-4cc1-96d7-5dcac3c8dffa	{"after": {"name": "Harness Plan v2", "price": "1300.00", "is_active": false}, "before": {"name": "Harness Plan", "price": "1250.00", "is_active": true}}	\N	\N	SUCCESS	2026-09-14 05:22:09.394835+00
465	bf725a8ec77f4d98	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Python-urllib/3.14	SUCCESS	2026-09-14 05:22:21.365125+00
246	11119667f9674ee5	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:19:01.969301+00
248	f7f43e7a8bb54305	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:25:52.335725+00
468	1142c47b5b8d4b31	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	9a938826-5f83-497a-8d48-3b592c50e0d2	{"after": {"is_active": false}, "before": {"is_active": true}}	\N	\N	SUCCESS	2026-09-14 05:31:50.33116+00
469	b6ecd8aa36174049	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	9a938826-5f83-497a-8d48-3b592c50e0d2	{"after": {"is_active": true}, "before": {"is_active": false}}	\N	\N	SUCCESS	2026-09-14 05:31:50.348628+00
92	bde9fe2203204e16	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:10:49.892088+00
449	a6aea268dd3748bc	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-25 19:08:05.193797+00
457	e8c531c14a1b4156	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-25 19:12:45.173498+00
466	73d6b81dc1774382	PLAN_CREATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	9a938826-5f83-497a-8d48-3b592c50e0d2	{"after": {"code": "SCR5AE9C", "price": "999.00"}}	\N	\N	SUCCESS	2026-09-14 05:31:50.259443+00
470	ef494fd8ed1f4c5e	SUBSCRIPTION_ASSIGNED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	a6762302-452d-407f-9c17-02d9c18617dd	{"after": {"plan": "SCR5AE9C", "status": "ACTIVE", "end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:31:50.44754+00
473	1c79faa92e7b4d61	SUBSCRIPTION_SUSPENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	a6762302-452d-407f-9c17-02d9c18617dd	{"after": {"reason": "harness check", "status": "SUSPENDED"}}	\N	\N	SUCCESS	2026-09-14 05:31:50.54914+00
479	ee9136c928344867	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	fb709927-3da5-4b2b-919e-76ce28ac8e83	{"after": {"is_active": false}, "before": {"is_active": true}}	\N	\N	SUCCESS	2026-09-14 05:40:26.898531+00
62	89b74f3c8fa64b6a	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:43:33.457692+00
63	dd2c8e8689f44c15	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:44:49.211828+00
64	1f10b635b2874d54	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 08:46:07.150936+00
106	47e966655d264f4b	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:21:30.014438+00
117	e29f47b5672e4748	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:25:48.441136+00
118	b85ed9e126154ed8	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:26:12.375886+00
119	a882e5d3e95b417d	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 09:26:20.786821+00
175	a8e13e13f0e14919	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 10:32:55.731732+00
176	410a797015d64f23	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 10:33:05.597981+00
178	65217c3cf7cd4d67	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 10:35:27.843011+00
179	29d26af5d6a74edd	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 10:35:37.74082+00
247	711ef9d3f0be4888	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:21:44.540289+00
249	d413cdd14def4702	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:25:57.786703+00
250	f94b3f094a5447e6	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:26:19.997306+00
252	cec1841c4eaa4ebc	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-23 11:27:16.663034+00
480	9be443866d6340fb	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	fb709927-3da5-4b2b-919e-76ce28ac8e83	{"after": {"is_active": true}, "before": {"is_active": false}}	\N	\N	SUCCESS	2026-09-14 05:40:26.934619+00
327	fcde6bf7dee945de	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-25 18:25:29.855943+00
481	9e3a46e543f946ee	SUBSCRIPTION_ASSIGNED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	dd64b796-51be-4a38-978d-500b15e64826	{"after": {"plan": "SCRC10F6", "status": "ACTIVE", "end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:40:27.004545+00
263	8bcad17784cb4f89	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-25 15:09:43.903664+00
264	a35a1b97c10b46d6	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36	SUCCESS	2026-08-25 15:10:43.576159+00
482	f1146c794ff94801	SUBSCRIPTION_EXTENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	dd64b796-51be-4a38-978d-500b15e64826	{"after": {"end_date": "2027-12-13"}, "before": {"end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:40:27.025427+00
487	f0cb54c8f157451a	PLAN_CREATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	a46f7f0e-b130-4199-b0cd-24e81e2687d8	{"after": {"code": "HARNESS7096", "price": "1250.00"}}	\N	\N	SUCCESS	2026-09-14 05:40:37.995854+00
488	7e427f163b8b4a08	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	a46f7f0e-b130-4199-b0cd-24e81e2687d8	{"after": {"name": "Harness Plan v2 HARNESS7096", "price": "1300.00", "is_active": false}, "before": {"name": "Harness Plan HARNESS7096", "price": "1250.00", "is_active": true}}	\N	\N	SUCCESS	2026-09-14 05:40:38.010394+00
489	5cf555cd6e6c4d3c	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	23218715-2d7a-485c-b04f-63cee77d76c4	society	23218715-2d7a-485c-b04f-63cee77d76c4	{"after": {}, "before": {}}	\N	\N	SUCCESS	2026-09-14 05:40:38.14059+00
491	7cec01ce5d5f4a78	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	def332f7-74b4-48fb-9514-ae1d7f886343	{"after": {"name": "Screen Plan v2 SCR660FD", "price": "1099.00", "max_flats": 300, "sort_order": 51, "trial_days": 7, "description": "d2"}, "before": {"name": "Screen Plan SCR660FD", "price": "999.00", "max_flats": null, "sort_order": 50, "trial_days": 14, "description": "d"}}	\N	\N	SUCCESS	2026-09-14 05:41:26.666081+00
498	825bd59d7ce344e9	SUBSCRIPTION_ASSIGNED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	4502d3b3-ce53-4705-91a9-ad97b1d8646b	{"after": {"plan": "TEST_PLAN", "status": "ACTIVE", "end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:41:26.900408+00
592	0d93225834cb428c	SOCIETY_LOCKED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	society	04ad0965-7713-414b-93c9-428d3ab1b0f7	{"after": {"reason": "gestet", "status": "LOCKED"}}	\N	\N	SUCCESS	2026-12-23 16:29:39.197256+00
593	20970706af1f4d67	SOCIETY_UNLOCKED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	society	04ad0965-7713-414b-93c9-428d3ab1b0f7	{"after": {"status": "ACTIVE"}}	\N	\N	SUCCESS	2026-12-23 16:29:49.794645+00
599	7b0d6a9185d24276	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 09:57:38.350407+00
606	e8e3084834924da7	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	23218715-2d7a-485c-b04f-63cee77d76c4	society	23218715-2d7a-485c-b04f-63cee77d76c4	{"after": {"water_auto_sync_enabled": true}, "before": {"water_auto_sync_enabled": false}}	\N	\N	SUCCESS	2026-12-26 15:52:15.165848+00
614	b687e8fb5ffc4293	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36	SUCCESS	2026-12-26 16:53:08.702839+00
621	2dc4aea61cca4021	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 18:58:07.211157+00
640	e4baaa000a294818	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-27 14:51:18.975146+00
645	ebdb4e6d50154888	LOGIN_SUCCESS	98aede0a-df3c-4e05-b735-a73a55b82225	arohip391@gmail.com	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-27 15:15:20.123131+00
490	2378641fa7504489	PLAN_CREATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	def332f7-74b4-48fb-9514-ae1d7f886343	{"after": {"code": "SCR660FD", "price": "999.00"}}	\N	\N	SUCCESS	2026-09-14 05:40:38.517177+00
497	72aab9982db34e44	SUBSCRIPTION_SUSPENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	396ecfe8-682d-4370-ad87-a2d621376c3f	{"after": {"reason": "harness check", "status": "SUSPENDED"}}	\N	\N	SUCCESS	2026-09-14 05:41:26.884389+00
594	3fc6615ca1ed4886	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-23 16:35:24.327126+00
601	44d124c2c1d34963	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 10:02:55.160589+00
609	567984f9e7624264	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	society	04ad0965-7713-414b-93c9-428d3ab1b0f7	{"after": {"electricity_auto_sync_enabled": true}, "before": {"electricity_auto_sync_enabled": false}}	\N	\N	SUCCESS	2026-12-26 15:52:44.198549+00
611	5aac053533d64541	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 15:53:29.718943+00
615	8bad6bb8a4d64cbd	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 17:44:30.508537+00
622	6154b84e385d4676	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 19:09:13.627677+00
623	e3d7cb1a4d3f4ded	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 19:10:01.416882+00
641	7256cf7f52374ad2	LOGIN_SUCCESS	b85087f0-ad4f-4f44-ac30-2f5998e9a995	pakshay131@gmail.com	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-27 14:53:06.462323+00
492	a36e69c40eb34ad0	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	def332f7-74b4-48fb-9514-ae1d7f886343	{"after": {"is_active": false}, "before": {"is_active": true}}	\N	\N	SUCCESS	2026-09-14 05:41:26.707219+00
494	300a4c03ab344748	SUBSCRIPTION_ASSIGNED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	396ecfe8-682d-4370-ad87-a2d621376c3f	{"after": {"plan": "SCR660FD", "status": "ACTIVE", "end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:41:26.797243+00
595	a4a913b501ed4cbb	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-23 16:44:41.947155+00
596	68a94b1b1a3444be	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 09:22:13.804075+00
602	7fbe1c1846a8487d	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 10:23:43.412724+00
603	394360c3abbc4877	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 10:25:44.667333+00
610	fdca26d9d06c480f	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	society	04ad0965-7713-414b-93c9-428d3ab1b0f7	{"after": {}, "before": {}}	\N	\N	SUCCESS	2026-12-26 15:52:50.045137+00
616	84c0fea09ac64ada	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 18:40:48.652863+00
619	669e6b990bd94084	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 18:47:44.270355+00
624	8a1c08f932fa4c8c	LOGIN_SUCCESS	befd8535-4086-4801-bc99-b873dda18b16	akshay131sai@gmail.com	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 19:13:41.460774+00
627	b201a83fe911420f	LOGIN_SUCCESS	befd8535-4086-4801-bc99-b873dda18b16	akshay131sai@gmail.com	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	2406:7400:63:3c3c:425f:694a:d592:de2a	okhttp/4.12.0	SUCCESS	2026-12-27 05:05:04.267051+00
632	f6e078d030de4cab	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	2406:7400:63:3c3c:d89b:8a26:2ef5:6b7e	okhttp/4.12.0	SUCCESS	2026-12-27 06:01:04.226994+00
642	a5146a422bf94825	LOGIN_SUCCESS	befd8535-4086-4801-bc99-b873dda18b16	akshay131sai@gmail.com	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	2406:7400:11d:f011:59af:424b:27f:54b5	Expo/1017901 CFNetwork/3896.200.61 Darwin/27.2.0	SUCCESS	2026-12-27 14:57:11.917972+00
493	b4d518c31b2e4773	PLAN_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	subscription_plan	def332f7-74b4-48fb-9514-ae1d7f886343	{"after": {"is_active": true}, "before": {"is_active": false}}	\N	\N	SUCCESS	2026-09-14 05:41:26.727789+00
495	fc229b815f38498a	SUBSCRIPTION_EXTENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	396ecfe8-682d-4370-ad87-a2d621376c3f	{"after": {"end_date": "2027-12-13"}, "before": {"end_date": "2027-09-14"}}	\N	\N	SUCCESS	2026-09-14 05:41:26.821846+00
590	07a1f242e9304fdc	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36	SUCCESS	2026-10-26 18:45:23.292368+00
597	02380a76981c4347	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 09:23:40.954119+00
604	26a8518afd524468	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.43.1	SUCCESS	2026-12-26 11:27:31.935204+00
612	ce702358598641cd	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 16:38:21.394209+00
617	7c6483e3343248a2	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 18:41:16.388344+00
620	53e89ef62ba14899	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 18:57:00.479732+00
625	57bc3dae2e05448c	LOGIN_SUCCESS	befd8535-4086-4801-bc99-b873dda18b16	akshay131sai@gmail.com	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	2406:7400:63:3c3c:80e5:5bc4:af9c:e29c	okhttp/4.12.0	SUCCESS	2026-12-26 19:18:32.984482+00
496	e5301ba801d444b6	SUBSCRIPTION_EXTENDED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	subscription	396ecfe8-682d-4370-ad87-a2d621376c3f	{"after": {"end_date": "2028-11-22"}, "before": {"end_date": "2027-12-13"}}	\N	\N	SUCCESS	2026-09-14 05:41:26.852901+00
499	24283828930a4863	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Python-urllib/3.14	SUCCESS	2026-09-14 05:41:31.221851+00
500	b32bf84eb63048d8	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	23218715-2d7a-485c-b04f-63cee77d76c4	society	23218715-2d7a-485c-b04f-63cee77d76c4	{"after": {"city": "Bengaluru"}, "before": {"city": "Pune"}}	\N	\N	SUCCESS	2026-09-14 05:45:40.643442+00
501	7eeffc327d544e0b	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36	SUCCESS	2026-10-09 15:20:36.613561+00
502	59cc3c7c5f4948cc	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36	SUCCESS	2026-10-09 15:21:26.351208+00
503	52e72f398f3546ba	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36	SUCCESS	2026-10-09 17:30:58.922402+00
598	f2ba53bb93e54430	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 09:55:15.628036+00
600	1b864a9929a940f0	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 10:00:51.206811+00
605	f95c91eb04de4f94	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 15:51:30.890161+00
607	52c523df71f84d0d	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	23218715-2d7a-485c-b04f-63cee77d76c4	society	23218715-2d7a-485c-b04f-63cee77d76c4	{"after": {"gas_auto_sync_enabled": true}, "before": {"gas_auto_sync_enabled": false}}	\N	\N	SUCCESS	2026-12-26 15:52:19.293148+00
608	c0855e4f97c34068	SOCIETY_UPDATED	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	society	04ad0965-7713-414b-93c9-428d3ab1b0f7	{"after": {"water_auto_sync_enabled": true}, "before": {"water_auto_sync_enabled": false}}	\N	\N	SUCCESS	2026-12-26 15:52:41.210297+00
613	fbc82f3111754039	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 16:42:53.933311+00
618	08e76b7215084f02	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36	SUCCESS	2026-12-26 18:41:40.380527+00
626	43621d76daab456f	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	2406:7400:63:3c3c:80e5:5bc4:af9c:e29c	okhttp/4.12.0	SUCCESS	2026-12-26 20:16:07.942664+00
629	8051215db2344ece	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	2406:7400:63:3c3c:425f:694a:d592:de2a	okhttp/4.12.0	SUCCESS	2026-12-27 05:29:50.948665+00
639	195ac8413cb241fb	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	2406:7400:11d:f011:59af:424b:27f:54b5	Expo/1017901 CFNetwork/3896.200.61 Darwin/27.2.0	SUCCESS	2026-12-27 13:51:11.282741+00
533	e01a3a5ebb2b4972	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36	SUCCESS	2026-10-21 16:23:36.886575+00
534	b7d5d68d133f4565	LOGIN_SUCCESS	bd575284-9bec-4147-9c65-3bd152f832d0	superadmin@nestflow.in	\N	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36	SUCCESS	2026-10-21 16:24:12.446127+00
535	5448b85bb8754790	LOGIN_SUCCESS	df899560-88e4-4bbc-aae4-bee65e063f1f	admin@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36	SUCCESS	2026-10-21 16:26:25.718549+00
536	1a25686873114f79	LOGIN_SUCCESS	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	resident@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36	SUCCESS	2026-10-21 16:45:49.424212+00
537	1364a3a2c05f407b	LOGIN_SUCCESS	6841f4ec-9159-4d38-b9e7-aaf6e2fb52ed	guard@greenvalley.in	04ad0965-7713-414b-93c9-428d3ab1b0f7	\N	\N	null	127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36	SUCCESS	2026-10-21 16:48:39.949921+00
\.


--
-- Data for Name: platform_users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.platform_users (firebase_uid, email, phone, display_name, is_super_admin, society_id, tenant_user_id, is_active, last_login_at, id, created_at, updated_at, password_hash, password_changed_at) FROM stdin;
dev-uid-admin@lakeview.in	admin@lakeview.in	9845011111	Priya Nair	f	23218715-2d7a-485c-b04f-63cee77d76c4	c1f5bc7e-ca93-452a-ac93-502f125e82bf	t	2026-08-23 08:35:12.353674+00	9dad3eb1-9c2b-4eab-a824-5b5188dd447e	2026-08-23 07:50:40.662701+00	2026-10-26 18:41:09.504344+00	scrypt$16384$8$1$FK3CQsvUEPVhCk9sitE4zA$rQe581PJ8-U6aPKRKEuaqGaN0A-uHYs3gb9b8QYNhE8	2026-10-26 18:41:09.584948+00
dev-uid-guard@greenvalley.in	guard@greenvalley.in	9822044444	Ramesh Yadav	f	04ad0965-7713-414b-93c9-428d3ab1b0f7	894791d4-d1ab-433c-8399-1b1776188836	t	2026-10-21 16:48:40.028026+00	6841f4ec-9159-4d38-b9e7-aaf6e2fb52ed	2026-08-23 07:56:43.324568+00	2026-10-26 18:41:13.09858+00	scrypt$16384$8$1$FK3CQsvUEPVhCk9sitE4zA$rQe581PJ8-U6aPKRKEuaqGaN0A-uHYs3gb9b8QYNhE8	2026-10-26 18:41:13.174945+00
dev-uid-arjun@greenvalley.in	arjun@greenvalley.in	\N	Arjun Kulkarni	f	04ad0965-7713-414b-93c9-428d3ab1b0f7	4b489904-5cdc-4503-a846-34f0e3ada5c5	t	\N	af7a2432-c5e4-4177-843b-d15f03e99a1d	2026-08-25 16:11:09.250518+00	2026-10-26 18:41:15.049956+00	scrypt$16384$8$1$FK3CQsvUEPVhCk9sitE4zA$rQe581PJ8-U6aPKRKEuaqGaN0A-uHYs3gb9b8QYNhE8	2026-10-26 18:41:15.12777+00
dev-uid-test-superadmin@nestflow.in	test-superadmin@nestflow.in	\N	Test Super Admin	t	\N	\N	t	\N	34b70c4d-bea3-4824-855e-60a5cff12eb5	2026-08-23 08:00:21.819716+00	2026-08-23 08:00:21.819716+00	\N	\N
dev-uid-priya.k@greenvalley.in	priya.k@greenvalley.in	\N	Priya Kulkarni	f	04ad0965-7713-414b-93c9-428d3ab1b0f7	1c6056cd-503b-4fbc-b1ce-65ca345ce2bf	t	\N	00c60a97-e861-4cfb-b090-9533602f7eec	2026-08-25 18:09:22.74269+00	2026-10-26 18:41:16.709258+00	scrypt$16384$8$1$FK3CQsvUEPVhCk9sitE4zA$rQe581PJ8-U6aPKRKEuaqGaN0A-uHYs3gb9b8QYNhE8	2026-10-26 18:41:16.794432+00
dev-uid-superadmin@nestflow.in	superadmin@nestflow.in	\N	Platform Administrator	t	\N	\N	t	2026-12-26 19:09:13.629296+00	bd575284-9bec-4147-9c65-3bd152f832d0	2026-08-23 07:45:11.287523+00	2026-12-26 19:09:13.627677+00	scrypt$16384$8$1$FK3CQsvUEPVhCk9sitE4zA$rQe581PJ8-U6aPKRKEuaqGaN0A-uHYs3gb9b8QYNhE8	2026-10-26 18:41:05.987035+00
dev-uid-resident@greenvalley.in	resident@greenvalley.in	9822033333	Sneha Kulkarni	f	04ad0965-7713-414b-93c9-428d3ab1b0f7	753630c7-3d03-4682-a678-d951759b629c	t	2026-12-27 13:51:11.307679+00	79f6ba48-d011-4cd7-a320-2b73ce0b8a47	2026-08-23 07:56:43.178216+00	2026-12-27 13:51:11.282741+00	scrypt$16384$8$1$FK3CQsvUEPVhCk9sitE4zA$rQe581PJ8-U6aPKRKEuaqGaN0A-uHYs3gb9b8QYNhE8	2026-10-26 18:41:11.391475+00
dev-uid-admin@greenvalley.in	admin@greenvalley.in	9822011111	Rohan Deshpande	f	04ad0965-7713-414b-93c9-428d3ab1b0f7	7a1541e5-89e5-4b6b-a709-ee2411ad8239	t	2026-12-27 14:51:19.054752+00	df899560-88e4-4bbc-aae4-bee65e063f1f	2026-08-23 07:50:40.106225+00	2026-12-27 14:51:18.975146+00	scrypt$16384$8$1$FK3CQsvUEPVhCk9sitE4zA$rQe581PJ8-U6aPKRKEuaqGaN0A-uHYs3gb9b8QYNhE8	2026-10-26 18:41:07.826164+00
dev-uid-pakshay131@gmail.com	pakshay131@gmail.com	9008521553	harish	f	04ad0965-7713-414b-93c9-428d3ab1b0f7	b61bf83c-9ca5-4baa-9c63-022851125ea8	t	2026-12-27 14:53:06.505989+00	b85087f0-ad4f-4f44-ac30-2f5998e9a995	2026-12-27 14:52:21.324751+00	2026-12-27 14:53:06.462323+00	\N	\N
dev-uid-akshay131sai@gmail.com	akshay131sai@gmail.com	9008521550	akshayp	f	04ad0965-7713-414b-93c9-428d3ab1b0f7	288ea1fa-b11b-4915-890b-a27eb4c7e43f	t	2026-12-27 14:57:11.953076+00	befd8535-4086-4801-bc99-b873dda18b16	2026-12-26 19:10:39.580767+00	2026-12-27 14:57:11.917972+00	scrypt$16384$8$1$dgvsV54zr41pdUYHih1vQA==$BHqB5YLiuCMMJPJZDPuwvMFubdPT7Lh7XjaHJRbsA9hW6expdy56lDkghU8WIJI6P//M6DBGa1ifW1LoIBSpSA==	2026-12-26 19:13:18.281268+00
dev-uid-arohip391@gmail.com	arohip391@gmail.com	9008521553	nani	f	04ad0965-7713-414b-93c9-428d3ab1b0f7	ece81a5e-f852-479b-928c-5677daa99f50	t	2026-12-27 15:15:20.165076+00	98aede0a-df3c-4e05-b735-a73a55b82225	2026-12-27 15:13:47.433541+00	2026-12-27 15:15:20.123131+00	\N	\N
\.


--
-- Data for Name: societies; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.societies (name, slug, registration_number, address_line1, address_line2, city, state, pincode, contact_email, contact_phone, timezone, status, total_flats, locked_at, locked_reason, archived_at, created_by, id, created_at, updated_at, water_auto_sync_enabled, electricity_auto_sync_enabled, gas_auto_sync_enabled) FROM stdin;
Lake View Heights	lake-view-heights	\N	Outer Ring Road	\N	Bengaluru	Karnataka	560103	office@lakeview.in	9845067890	Asia/Kolkata	ACTIVE	12	\N	\N	\N	bd575284-9bec-4147-9c65-3bd152f832d0	23218715-2d7a-485c-b04f-63cee77d76c4	2026-08-23 07:50:40.662701+00	2026-12-26 15:52:19.293148+00	t	f	t
Green Valley Residency	green-valley-residency	\N	Baner Road	\N	Pune	Maharashtra	411045	office@greenvalley.in	9822012345	Asia/Kolkata	ACTIVE	192	\N	\N	\N	bd575284-9bec-4147-9c65-3bd152f832d0	04ad0965-7713-414b-93c9-428d3ab1b0f7	2026-08-23 07:50:40.106225+00	2026-12-26 15:52:44.198549+00	t	t	f
\.


--
-- Data for Name: society_admin_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.society_admin_assignments (society_id, platform_user_id, assigned_by, assigned_at, revoked_at, revoked_by, revoked_reason, is_active, id, created_at, updated_at) FROM stdin;
04ad0965-7713-414b-93c9-428d3ab1b0f7	df899560-88e4-4bbc-aae4-bee65e063f1f	bd575284-9bec-4147-9c65-3bd152f832d0	2026-08-23 07:50:40.140499+00	\N	\N	\N	t	a82fcb2a-be4f-4998-a40f-af51145af847	2026-08-23 07:50:40.106225+00	2026-08-23 07:50:40.106225+00
23218715-2d7a-485c-b04f-63cee77d76c4	9dad3eb1-9c2b-4eab-a824-5b5188dd447e	bd575284-9bec-4147-9c65-3bd152f832d0	2026-08-23 07:50:40.683367+00	\N	\N	\N	t	03ba0e58-8658-4fc6-861f-cd2cb6f02680	2026-08-23 07:50:40.662701+00	2026-08-23 07:50:40.662701+00
\.


--
-- Data for Name: subscription_plans; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.subscription_plans (name, code, description, price, billing_cycle, max_flats, max_users, features, trial_days, is_active, sort_order, id, created_at, updated_at) FROM stdin;
Starter	STARTER	For small societies getting started.	999.00	MONTHLY	50	100	{"billing": true, "reports": false, "visitors": true}	14	t	1	d17bc920-07b0-4876-8088-8a1455571c54	2026-08-23 07:45:11.287523+00	2026-08-23 07:45:11.287523+00
Growth	GROWTH	For growing societies with multiple buildings.	2499.00	MONTHLY	250	600	{"billing": true, "reports": true, "visitors": true}	14	t	2	7f20784b-5142-41c2-a1fd-72dea7ac4aed	2026-08-23 07:45:11.287523+00	2026-08-23 07:45:11.287523+00
Enterprise	ENTERPRISE	Unlimited flats, priority support.	6999.00	MONTHLY	\N	\N	{"api": true, "billing": true, "reports": true, "visitors": true}	30	t	3	1a7cacfe-87e1-45ed-a50c-ee971c8a1623	2026-08-23 07:45:11.287523+00	2026-08-23 07:45:11.287523+00
Test Plan	TEST_PLAN	\N	0.00	MONTHLY	100	200	{}	30	t	0	f28e46c3-8ccd-43cb-beda-7ca692b865df	2026-08-23 08:00:21.819716+00	2026-08-23 08:00:21.819716+00
Harness Plan v2	HARNESS92CB	harness	1300.00	MONTHLY	500	900	{"reports": true}	14	f	99	6292bd76-dccf-4cc1-96d7-5dcac3c8dffa	2026-09-14 05:22:09.359338+00	2026-09-14 05:22:09.394835+00
Screen Plan v2	SCR5AE9C	d2	1099.00	MONTHLY	300	\N	{}	7	t	51	9a938826-5f83-497a-8d48-3b592c50e0d2	2026-09-14 05:31:50.259443+00	2026-09-14 05:31:50.348628+00
Harness Plan	HARNESS857E	harness	1250.00	MONTHLY	500	900	{"reports": true}	14	t	99	57d2f465-6534-47e8-952b-45c4e0d88dec	2026-09-14 05:40:26.377692+00	2026-09-14 05:40:26.377692+00
Screen Plan	SCRC10F6	d	999.00	MONTHLY	\N	\N	{}	14	t	50	fb709927-3da5-4b2b-919e-76ce28ac8e83	2026-09-14 05:40:26.837667+00	2026-09-14 05:40:26.934619+00
Harness Plan v2 HARNESS7096	HARNESS7096	harness	1300.00	MONTHLY	500	900	{"reports": true}	14	f	99	a46f7f0e-b130-4199-b0cd-24e81e2687d8	2026-09-14 05:40:37.995854+00	2026-09-14 05:40:38.010394+00
Screen Plan v2 SCR660FD	SCR660FD	d2	1099.00	MONTHLY	300	\N	{}	7	t	51	def332f7-74b4-48fb-9514-ae1d7f886343	2026-09-14 05:40:38.517177+00	2026-09-14 05:41:26.727789+00
\.


--
-- Data for Name: subscriptions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.subscriptions (society_id, plan_id, status, start_date, end_date, is_current, price_snapshot, max_flats_snapshot, max_users_snapshot, cancelled_at, cancellation_reason, notes, created_by, id, created_at, updated_at) FROM stdin;
04ad0965-7713-414b-93c9-428d3ab1b0f7	d17bc920-07b0-4876-8088-8a1455571c54	ACTIVE	2026-08-23	2026-10-06	f	999.00	50	100	\N	\N	Non-payment	bd575284-9bec-4147-9c65-3bd152f832d0	955f7b5a-2aba-4043-be2d-6faa9c995300	2026-08-23 07:50:40.554521+00	2026-09-14 05:31:50.44754+00
04ad0965-7713-414b-93c9-428d3ab1b0f7	9a938826-5f83-497a-8d48-3b592c50e0d2	SUSPENDED	2026-09-14	2028-11-22	f	1099.00	300	\N	\N	\N	harness check	bd575284-9bec-4147-9c65-3bd152f832d0	a6762302-452d-407f-9c17-02d9c18617dd	2026-09-14 05:31:50.44754+00	2026-09-14 05:31:50.581978+00
04ad0965-7713-414b-93c9-428d3ab1b0f7	f28e46c3-8ccd-43cb-beda-7ca692b865df	ACTIVE	2026-09-14	2027-09-14	f	0.00	100	200	\N	\N	restored by harness	bd575284-9bec-4147-9c65-3bd152f832d0	10b6cf2d-6991-4a15-88c7-c9aa7ea07cae	2026-09-14 05:31:50.581978+00	2026-09-14 05:40:27.004545+00
04ad0965-7713-414b-93c9-428d3ab1b0f7	fb709927-3da5-4b2b-919e-76ce28ac8e83	SUSPENDED	2026-09-14	2028-11-22	f	999.00	\N	\N	\N	\N	harness check	bd575284-9bec-4147-9c65-3bd152f832d0	dd64b796-51be-4a38-978d-500b15e64826	2026-09-14 05:40:27.004545+00	2026-09-14 05:40:27.125149+00
04ad0965-7713-414b-93c9-428d3ab1b0f7	f28e46c3-8ccd-43cb-beda-7ca692b865df	ACTIVE	2026-09-14	2027-09-14	f	0.00	100	200	\N	\N	restored by harness	bd575284-9bec-4147-9c65-3bd152f832d0	1a44fadc-5e53-42ec-9e67-638797b4a93b	2026-09-14 05:40:27.125149+00	2026-09-14 05:41:26.797243+00
04ad0965-7713-414b-93c9-428d3ab1b0f7	def332f7-74b4-48fb-9514-ae1d7f886343	SUSPENDED	2026-09-14	2028-11-22	f	1099.00	300	\N	\N	\N	harness check	bd575284-9bec-4147-9c65-3bd152f832d0	396ecfe8-682d-4370-ad87-a2d621376c3f	2026-09-14 05:41:26.797243+00	2026-09-14 05:41:26.900408+00
04ad0965-7713-414b-93c9-428d3ab1b0f7	f28e46c3-8ccd-43cb-beda-7ca692b865df	ACTIVE	2026-09-14	2027-09-14	t	0.00	100	200	\N	\N	restored by harness	bd575284-9bec-4147-9c65-3bd152f832d0	4502d3b3-ce53-4705-91a9-ad97b1d8646b	2026-09-14 05:41:26.900408+00	2026-09-14 05:41:26.900408+00
23218715-2d7a-485c-b04f-63cee77d76c4	d17bc920-07b0-4876-8088-8a1455571c54	EXPIRED	2026-08-23	2026-09-06	t	999.00	50	100	\N	\N	\N	bd575284-9bec-4147-9c65-3bd152f832d0	266c5a69-8b24-439e-8d5a-2fbef147f17e	2026-08-23 07:50:40.890875+00	2026-12-23 17:40:07.993001+00
\.


--
-- Name: platform_audit_logs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.platform_audit_logs_id_seq', 647, true);


--
-- Name: society_db_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.society_db_seq', 142, true);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: database_registry pk_database_registry; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.database_registry
    ADD CONSTRAINT pk_database_registry PRIMARY KEY (id);


--
-- Name: platform_audit_logs pk_platform_audit_logs; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_audit_logs
    ADD CONSTRAINT pk_platform_audit_logs PRIMARY KEY (id);


--
-- Name: platform_users pk_platform_users; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_users
    ADD CONSTRAINT pk_platform_users PRIMARY KEY (id);


--
-- Name: refresh_tokens pk_refresh_tokens; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT pk_refresh_tokens PRIMARY KEY (id);


--
-- Name: societies pk_societies; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.societies
    ADD CONSTRAINT pk_societies PRIMARY KEY (id);


--
-- Name: society_admin_assignments pk_society_admin_assignments; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.society_admin_assignments
    ADD CONSTRAINT pk_society_admin_assignments PRIMARY KEY (id);


--
-- Name: subscription_plans pk_subscription_plans; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_plans
    ADD CONSTRAINT pk_subscription_plans PRIMARY KEY (id);


--
-- Name: subscriptions pk_subscriptions; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT pk_subscriptions PRIMARY KEY (id);


--
-- Name: database_registry uq_database_registry_database_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.database_registry
    ADD CONSTRAINT uq_database_registry_database_name UNIQUE (database_name);


--
-- Name: database_registry uq_database_registry_sequence_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.database_registry
    ADD CONSTRAINT uq_database_registry_sequence_number UNIQUE (sequence_number);


--
-- Name: database_registry uq_database_registry_society_id; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.database_registry
    ADD CONSTRAINT uq_database_registry_society_id UNIQUE (society_id);


--
-- Name: societies uq_societies_slug; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.societies
    ADD CONSTRAINT uq_societies_slug UNIQUE (slug);


--
-- Name: subscription_plans uq_subscription_plans_code; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_plans
    ADD CONSTRAINT uq_subscription_plans_code UNIQUE (code);


--
-- Name: subscription_plans uq_subscription_plans_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_plans
    ADD CONSTRAINT uq_subscription_plans_name UNIQUE (name);


--
-- Name: ix_platform_audit_action; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_platform_audit_action ON public.platform_audit_logs USING btree (action, created_at DESC);


--
-- Name: ix_platform_audit_actor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_platform_audit_actor ON public.platform_audit_logs USING btree (actor_id, created_at DESC);


--
-- Name: ix_platform_audit_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_platform_audit_created ON public.platform_audit_logs USING btree (created_at DESC);


--
-- Name: ix_platform_audit_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_platform_audit_society ON public.platform_audit_logs USING btree (society_id, created_at DESC);


--
-- Name: ix_platform_users_email_lower; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_platform_users_email_lower ON public.platform_users USING btree (lower((email)::text));


--
-- Name: ix_platform_users_firebase_uid; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ix_platform_users_firebase_uid ON public.platform_users USING btree (firebase_uid);


--
-- Name: ix_platform_users_society; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_platform_users_society ON public.platform_users USING btree (society_id) WHERE (society_id IS NOT NULL);


--
-- Name: ix_refresh_tokens_family; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_refresh_tokens_family ON public.refresh_tokens USING btree (family_id);


--
-- Name: ix_refresh_tokens_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_refresh_tokens_user ON public.refresh_tokens USING btree (platform_user_id);


--
-- Name: ix_societies_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_societies_status ON public.societies USING btree (status);


--
-- Name: ix_societies_status_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_societies_status_active ON public.societies USING btree (status) WHERE (status <> 'ARCHIVED'::public.society_status);


--
-- Name: ix_subscriptions_expiry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_subscriptions_expiry ON public.subscriptions USING btree (end_date) WHERE (is_current AND (status = ANY (ARRAY['TRIAL'::public.subscription_status, 'ACTIVE'::public.subscription_status])));


--
-- Name: ux_platform_users_society_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_platform_users_society_email ON public.platform_users USING btree (society_id, lower((email)::text)) WHERE (society_id IS NOT NULL);


--
-- Name: ux_society_admin_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_society_admin_active ON public.society_admin_assignments USING btree (society_id, platform_user_id) WHERE is_active;


--
-- Name: ux_subscriptions_current; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_subscriptions_current ON public.subscriptions USING btree (society_id) WHERE is_current;


--
-- Name: database_registry fk_database_registry_society_id_societies; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.database_registry
    ADD CONSTRAINT fk_database_registry_society_id_societies FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: platform_audit_logs fk_platform_audit_logs_actor_id_platform_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_audit_logs
    ADD CONSTRAINT fk_platform_audit_logs_actor_id_platform_users FOREIGN KEY (actor_id) REFERENCES public.platform_users(id) ON DELETE SET NULL;


--
-- Name: platform_audit_logs fk_platform_audit_logs_society_id_societies; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_audit_logs
    ADD CONSTRAINT fk_platform_audit_logs_society_id_societies FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE SET NULL;


--
-- Name: platform_users fk_platform_users_society_id_societies; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.platform_users
    ADD CONSTRAINT fk_platform_users_society_id_societies FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: refresh_tokens fk_refresh_tokens_platform_user_id_platform_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT fk_refresh_tokens_platform_user_id_platform_users FOREIGN KEY (platform_user_id) REFERENCES public.platform_users(id) ON DELETE CASCADE;


--
-- Name: society_admin_assignments fk_society_admin_assignments_assigned_by_platform_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.society_admin_assignments
    ADD CONSTRAINT fk_society_admin_assignments_assigned_by_platform_users FOREIGN KEY (assigned_by) REFERENCES public.platform_users(id) ON DELETE SET NULL;


--
-- Name: society_admin_assignments fk_society_admin_assignments_platform_user_id_platform_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.society_admin_assignments
    ADD CONSTRAINT fk_society_admin_assignments_platform_user_id_platform_users FOREIGN KEY (platform_user_id) REFERENCES public.platform_users(id) ON DELETE CASCADE;


--
-- Name: society_admin_assignments fk_society_admin_assignments_revoked_by_platform_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.society_admin_assignments
    ADD CONSTRAINT fk_society_admin_assignments_revoked_by_platform_users FOREIGN KEY (revoked_by) REFERENCES public.platform_users(id) ON DELETE SET NULL;


--
-- Name: society_admin_assignments fk_society_admin_assignments_society_id_societies; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.society_admin_assignments
    ADD CONSTRAINT fk_society_admin_assignments_society_id_societies FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- Name: subscriptions fk_subscriptions_created_by_platform_users; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT fk_subscriptions_created_by_platform_users FOREIGN KEY (created_by) REFERENCES public.platform_users(id) ON DELETE SET NULL;


--
-- Name: subscriptions fk_subscriptions_plan_id_subscription_plans; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT fk_subscriptions_plan_id_subscription_plans FOREIGN KEY (plan_id) REFERENCES public.subscription_plans(id) ON DELETE RESTRICT;


--
-- Name: subscriptions fk_subscriptions_society_id_societies; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT fk_subscriptions_society_id_societies FOREIGN KEY (society_id) REFERENCES public.societies(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict Ng4iMbXdSSYcIlhZfki5FJSPdRLapez4djvmtydso1KlwRSyb1E2wVDkN7W2ZJ1

