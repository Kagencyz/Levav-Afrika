CREATE TYPE "public"."application_status" AS ENUM('submitted', 'reviewing', 'shortlisted', 'interview', 'offered', 'hired', 'not_selected', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."apply_method" AS ENUM('levav', 'external_url', 'email');--> statement-breakpoint
CREATE TYPE "public"."job_boost_status" AS ENUM('pending', 'confirmed', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."employment_type" AS ENUM('full_time', 'part_time', 'contract', 'temporary', 'internship');--> statement-breakpoint
CREATE TYPE "public"."job_source" AS ENUM('employer', 'curated');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('pending_review', 'open', 'closed', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."momo_provider" AS ENUM('mtn_momo', 'airtel_money');--> statement-breakpoint
CREATE TYPE "public"."salary_period" AS ENUM('hour', 'day', 'month', 'year');--> statement-breakpoint
CREATE TYPE "public"."job_tracker_stage" AS ENUM('saved', 'applied', 'interviewing', 'offer', 'closed');--> statement-breakpoint
CREATE TYPE "public"."work_mode" AS ENUM('on_site', 'hybrid', 'remote');--> statement-breakpoint
CREATE TABLE "job_application_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"from_status" "application_status",
	"to_status" "application_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_application_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"applicant_name" varchar(255) NOT NULL,
	"applicant_email" varchar(320) NOT NULL,
	"applicant_phone" varchar(40) NOT NULL,
	"cover_note" text NOT NULL,
	"cv_link" varchar(1000),
	"profile_snapshot" jsonb,
	"status" "application_status" DEFAULT 'submitted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_applications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"action" varchar(80) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" uuid NOT NULL,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_boosts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"plan_code" varchar(40) NOT NULL,
	"days" integer NOT NULL,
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
	CONSTRAINT "job_boosts_amount_positive" CHECK ("job_boosts"."amount" > 0 AND "job_boosts"."days" > 0)
);
--> statement-breakpoint
ALTER TABLE "job_boosts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_tracker" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"stage" "job_tracker_stage" DEFAULT 'saved' NOT NULL,
	"note" varchar(1000),
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_tracker" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "job_source" NOT NULL,
	"organization_id" uuid,
	"posted_by_user_id" uuid NOT NULL,
	"employer_name" varchar(255) NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text NOT NULL,
	"requirements" text,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"category" varchar(80) NOT NULL,
	"role_id" uuid,
	"employment_type" "employment_type" NOT NULL,
	"work_mode" "work_mode" NOT NULL,
	"seniority" "career_seniority" NOT NULL,
	"country" varchar(80) DEFAULT 'Zambia' NOT NULL,
	"province" varchar(80),
	"city" varchar(120),
	"salary_min" integer,
	"salary_max" integer,
	"salary_currency" varchar(3) DEFAULT 'ZMW' NOT NULL,
	"salary_period" "salary_period",
	"apply_method" "apply_method" NOT NULL,
	"apply_url" varchar(1000),
	"apply_email" varchar(320),
	"source_name" varchar(255),
	"source_url" varchar(1000),
	"status" "job_status" DEFAULT 'pending_review' NOT NULL,
	"review_note" varchar(500),
	"closes_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"published_at" timestamp with time zone,
	"featured_until" timestamp with time zone,
	"view_count" integer DEFAULT 0 NOT NULL,
	"apply_click_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_source_shape" CHECK (("jobs"."source" = 'employer' AND "jobs"."organization_id" IS NOT NULL)
        OR ("jobs"."source" = 'curated' AND "jobs"."source_url" IS NOT NULL AND "jobs"."source_name" IS NOT NULL)),
	CONSTRAINT "jobs_apply_shape" CHECK (("jobs"."apply_method" = 'levav' AND "jobs"."source" = 'employer')
        OR ("jobs"."apply_method" = 'external_url' AND "jobs"."apply_url" IS NOT NULL)
        OR ("jobs"."apply_method" = 'email' AND "jobs"."apply_email" IS NOT NULL)),
	CONSTRAINT "jobs_salary_shape" CHECK (("jobs"."salary_min" IS NULL OR "jobs"."salary_min" >= 0)
        AND ("jobs"."salary_max" IS NULL OR "jobs"."salary_min" IS NULL OR "jobs"."salary_max" >= "jobs"."salary_min")
        AND (("jobs"."salary_min" IS NULL AND "jobs"."salary_max" IS NULL) OR "jobs"."salary_period" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "job_application_events" ADD CONSTRAINT "job_application_events_application_id_job_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."job_applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_application_events" ADD CONSTRAINT "job_application_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_audit_log" ADD CONSTRAINT "job_audit_log_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_boosts" ADD CONSTRAINT "job_boosts_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_boosts" ADD CONSTRAINT "job_boosts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_boosts" ADD CONSTRAINT "job_boosts_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_boosts" ADD CONSTRAINT "job_boosts_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_tracker" ADD CONSTRAINT "job_tracker_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_tracker" ADD CONSTRAINT "job_tracker_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_posted_by_user_id_users_id_fk" FOREIGN KEY ("posted_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_role_id_career_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."career_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_application_events_app_idx" ON "job_application_events" USING btree ("application_id");--> statement-breakpoint
CREATE UNIQUE INDEX "job_applications_job_user_unique" ON "job_applications" USING btree ("job_id","user_id");--> statement-breakpoint
CREATE INDEX "job_applications_user_idx" ON "job_applications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "job_audit_entity_idx" ON "job_audit_log" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "job_boosts_provider_ref_unique" ON "job_boosts" USING btree ("provider","transaction_ref");--> statement-breakpoint
CREATE INDEX "job_boosts_status_idx" ON "job_boosts" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "job_tracker_user_job_unique" ON "job_tracker" USING btree ("user_id","job_id");--> statement-breakpoint
CREATE INDEX "jobs_status_published_idx" ON "jobs" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "jobs_org_idx" ON "jobs" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "jobs_featured_idx" ON "jobs" USING btree ("featured_until");--> statement-breakpoint
CREATE POLICY "job_application_events_service_select" ON "job_application_events" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_application_events_service_insert" ON "job_application_events" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_applications_service_select" ON "job_applications" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_applications_service_insert" ON "job_applications" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_applications_service_update" ON "job_applications" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_audit_service_select" ON "job_audit_log" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_audit_service_insert" ON "job_audit_log" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_boosts_service_select" ON "job_boosts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_boosts_service_insert" ON "job_boosts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_boosts_service_update" ON "job_boosts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_tracker_service_select" ON "job_tracker" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_tracker_service_insert" ON "job_tracker" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_tracker_service_update" ON "job_tracker" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "jobs_service_select" ON "jobs" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "jobs_service_insert" ON "jobs" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "jobs_service_update" ON "jobs" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Hand-written grants (PDR-0018). levav_app only; no DELETE, no TRUNCATE.
GRANT SELECT, INSERT, UPDATE ON public.jobs, public.job_applications, public.job_tracker, public.job_boosts TO levav_app;--> statement-breakpoint
GRANT SELECT, INSERT ON public.job_application_events, public.job_audit_log TO levav_app;--> statement-breakpoint
REVOKE ALL ON public.jobs, public.job_applications, public.job_application_events, public.job_tracker, public.job_boosts, public.job_audit_log FROM public, anon, authenticated;
