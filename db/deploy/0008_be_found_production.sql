-- Levav "Be found" — production deploy of migration 0008_be_found (PDR-0021, WP-0701).
-- Additive only: five new tables, new nullable or defaulted columns on talents. No data is changed.
-- Existing talent profiles start as draft, hidden from employers and unvetted.
-- Runs as ONE transaction: if anything fails, nothing is changed.
-- Rollback: db/rollbacks/0008_be_found.sql

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.jobs') IS NULL OR to_regclass('public.job_boosts') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0007 (jobs) is not applied to this database. Stop.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'levav_app') THEN
    RAISE EXCEPTION 'Levav: role levav_app does not exist. Stop.';
  END IF;
  IF to_regclass('public.contact_requests') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0008 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TYPE "public"."contact_request_status" AS ENUM('pending', 'accepted', 'declined', 'withdrawn');
CREATE TYPE "public"."talent_availability" AS ENUM('now', 'within_month', 'open_to_offers', 'not_looking');
CREATE TYPE "public"."talent_vetting_status" AS ENUM('draft', 'pending', 'vetted', 'rejected');
CREATE TABLE "admin_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"action" varchar(80) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" uuid NOT NULL,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "admin_audit_log" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "contact_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"job_id" uuid,
	"message" text NOT NULL,
	"status" "contact_request_status" DEFAULT 'pending' NOT NULL,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "contact_requests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "hire_credit_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"credits" integer NOT NULL,
	"amount" integer NOT NULL,
	"currency" varchar(3) DEFAULT 'ZMW' NOT NULL,
	"provider" "momo_provider" NOT NULL,
	"payer_phone" varchar(40) NOT NULL,
	"transaction_ref" varchar(80) NOT NULL,
	"status" "job_boost_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"review_note" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hire_credit_positive" CHECK ("hire_credit_purchases"."credits" > 0 AND "hire_credit_purchases"."amount" > 0)
);

ALTER TABLE "hire_credit_purchases" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "talent_education" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"institution" varchar(200) NOT NULL,
	"qualification" varchar(200) NOT NULL,
	"field_of_study" varchar(160),
	"start_year" integer,
	"end_year" integer,
	"self_declared" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "talent_education" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "talent_experience" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"title" varchar(160) NOT NULL,
	"organisation_name" varchar(200) NOT NULL,
	"start_year" integer NOT NULL,
	"end_year" integer,
	"is_current" boolean DEFAULT false NOT NULL,
	"description" text,
	"self_declared" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "talent_experience_years" CHECK ("talent_experience"."start_year" BETWEEN 1950 AND 2100 AND ("talent_experience"."end_year" IS NULL OR "talent_experience"."end_year" >= "talent_experience"."start_year"))
);

ALTER TABLE "talent_experience" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "talents" ADD COLUMN "headline" varchar(160);
ALTER TABLE "talents" ADD COLUMN "province" varchar(80);
ALTER TABLE "talents" ADD COLUMN "town" varchar(120);
ALTER TABLE "talents" ADD COLUMN "role_id" uuid;
ALTER TABLE "talents" ADD COLUMN "seniority" "career_seniority";
ALTER TABLE "talents" ADD COLUMN "languages" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "talents" ADD COLUMN "availability" "talent_availability" DEFAULT 'not_looking' NOT NULL;
ALTER TABLE "talents" ADD COLUMN "expected_pay_min" integer;
ALTER TABLE "talents" ADD COLUMN "cv_link" varchar(1000);
ALTER TABLE "talents" ADD COLUMN "phone" varchar(40);
ALTER TABLE "talents" ADD COLUMN "open_to_employers" boolean DEFAULT false NOT NULL;
ALTER TABLE "talents" ADD COLUMN "vetting_status" "talent_vetting_status" DEFAULT 'draft' NOT NULL;
ALTER TABLE "talents" ADD COLUMN "vetting_note" varchar(500);
ALTER TABLE "talents" ADD COLUMN "submitted_at" timestamp with time zone;
ALTER TABLE "talents" ADD COLUMN "vetted_at" timestamp with time zone;
ALTER TABLE "talents" ADD COLUMN "vetted_by_user_id" uuid;
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "hire_credit_purchases" ADD CONSTRAINT "hire_credit_purchases_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "hire_credit_purchases" ADD CONSTRAINT "hire_credit_purchases_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "hire_credit_purchases" ADD CONSTRAINT "hire_credit_purchases_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "talent_education" ADD CONSTRAINT "talent_education_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "talent_experience" ADD CONSTRAINT "talent_experience_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE no action ON UPDATE no action;
CREATE INDEX "admin_audit_entity_idx" ON "admin_audit_log" USING btree ("entity_type","entity_id");
CREATE INDEX "contact_requests_talent_idx" ON "contact_requests" USING btree ("talent_id","status");
CREATE INDEX "contact_requests_org_idx" ON "contact_requests" USING btree ("organization_id");
CREATE UNIQUE INDEX "contact_requests_one_pending" ON "contact_requests" USING btree ("talent_id","organization_id") WHERE status = 'pending';
CREATE UNIQUE INDEX "hire_credit_provider_ref_unique" ON "hire_credit_purchases" USING btree ("provider","transaction_ref");
CREATE INDEX "hire_credit_org_idx" ON "hire_credit_purchases" USING btree ("organization_id","status");
CREATE INDEX "talent_education_talent_idx" ON "talent_education" USING btree ("talent_id");
CREATE INDEX "talent_experience_talent_idx" ON "talent_experience" USING btree ("talent_id");
ALTER TABLE "talents" ADD CONSTRAINT "talents_role_id_career_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."career_roles"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "talents" ADD CONSTRAINT "talents_vetted_by_user_id_users_id_fk" FOREIGN KEY ("vetted_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
CREATE INDEX "talents_discovery_idx" ON "talents" USING btree ("vetting_status","open_to_employers");
CREATE POLICY "admin_audit_service_select" ON "admin_audit_log" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "admin_audit_service_insert" ON "admin_audit_log" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "contact_requests_service_select" ON "contact_requests" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "contact_requests_service_insert" ON "contact_requests" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "contact_requests_service_update" ON "contact_requests" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "hire_credit_purchases_service_select" ON "hire_credit_purchases" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "hire_credit_purchases_service_insert" ON "hire_credit_purchases" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "hire_credit_purchases_service_update" ON "hire_credit_purchases" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "talent_education_service_select" ON "talent_education" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "talent_education_service_insert" ON "talent_education" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "talent_education_service_update" ON "talent_education" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "talent_experience_service_select" ON "talent_experience" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "talent_experience_service_insert" ON "talent_experience" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "talent_experience_service_update" ON "talent_experience" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
-- Hand-written grants (PDR-0021). levav_app only; no DELETE; audit log append-only.
GRANT SELECT, INSERT, UPDATE ON public.talent_experience, public.talent_education, public.contact_requests, public.hire_credit_purchases TO levav_app;
GRANT SELECT, INSERT ON public.admin_audit_log TO levav_app;
REVOKE ALL ON public.talent_experience, public.talent_education, public.contact_requests, public.hire_credit_purchases, public.admin_audit_log FROM public, anon, authenticated;

-- Production default privileges give anon/authenticated access to new tables; remove it explicitly.
REVOKE ALL ON public.talent_experience, public.talent_education, public.contact_requests, public.hire_credit_purchases, public.admin_audit_log FROM anon, authenticated;

COMMIT;
