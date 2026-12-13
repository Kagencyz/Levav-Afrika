-- Levav QuickWork step 1: production deploy of migration 0017 (PDR-0033).
-- Adds quickwork_availability and quickwork_tasks, and their enums. No existing data changes.
-- Runs as ONE transaction: if anything fails, nothing changes.
-- Rollback (after rolling the app back): DROP TABLE public.quickwork_tasks, public.quickwork_availability;
--   DROP TYPE public.quickwork_rate_unit, public.quickwork_listing_status, public.quickwork_task_status;

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.payments') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0016 (payments) is not applied to this database. Stop.';
  END IF;
  IF to_regclass('public.quickwork_availability') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0017 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TYPE "public"."quickwork_listing_status" AS ENUM('active', 'paused');
CREATE TYPE "public"."quickwork_rate_unit" AS ENUM('hour', 'day', 'job');
CREATE TYPE "public"."quickwork_task_status" AS ENUM('open', 'closed');
CREATE TABLE "quickwork_availability" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"offer" varchar(160) NOT NULL,
	"category" varchar(40) NOT NULL,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"windows" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"available_from" date,
	"available_until" date,
	"rate_ngwee" integer NOT NULL,
	"rate_unit" "quickwork_rate_unit" NOT NULL,
	"min_hours" integer,
	"max_hours" integer,
	"province" varchar(80),
	"town" varchar(120),
	"on_site" boolean DEFAULT true NOT NULL,
	"remote" boolean DEFAULT false NOT NULL,
	"status" "quickwork_listing_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quickwork_availability_rate_positive" CHECK ("quickwork_availability"."rate_ngwee" > 0),
	CONSTRAINT "quickwork_availability_mode" CHECK ("quickwork_availability"."on_site" OR "quickwork_availability"."remote"),
	CONSTRAINT "quickwork_availability_hours" CHECK (("quickwork_availability"."min_hours" IS NULL OR "quickwork_availability"."min_hours" > 0) AND ("quickwork_availability"."max_hours" IS NULL OR "quickwork_availability"."min_hours" IS NULL OR "quickwork_availability"."max_hours" >= "quickwork_availability"."min_hours"))
);

ALTER TABLE "quickwork_availability" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "quickwork_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_user_id" uuid NOT NULL,
	"title" varchar(160) NOT NULL,
	"details" text NOT NULL,
	"done_means" varchar(600) NOT NULL,
	"category" varchar(40) NOT NULL,
	"province" varchar(80),
	"town" varchar(120),
	"remote" boolean DEFAULT false NOT NULL,
	"starts_on" date NOT NULL,
	"hours" integer NOT NULL,
	"budget_ngwee" integer NOT NULL,
	"budget_unit" "quickwork_rate_unit" NOT NULL,
	"status" "quickwork_task_status" DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quickwork_tasks_budget_positive" CHECK ("quickwork_tasks"."budget_ngwee" > 0),
	CONSTRAINT "quickwork_tasks_hours" CHECK ("quickwork_tasks"."hours" BETWEEN 1 AND 744),
	CONSTRAINT "quickwork_tasks_place" CHECK ("quickwork_tasks"."remote" OR "quickwork_tasks"."province" IS NOT NULL)
);

ALTER TABLE "quickwork_tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "quickwork_availability" ADD CONSTRAINT "quickwork_availability_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_availability" ADD CONSTRAINT "quickwork_availability_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_tasks" ADD CONSTRAINT "quickwork_tasks_client_user_id_users_id_fk" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "quickwork_availability_talent_unique" ON "quickwork_availability" USING btree ("talent_id");
CREATE INDEX "quickwork_availability_browse_idx" ON "quickwork_availability" USING btree ("status","category","province");
CREATE INDEX "quickwork_tasks_browse_idx" ON "quickwork_tasks" USING btree ("status","starts_on");
CREATE INDEX "quickwork_tasks_client_idx" ON "quickwork_tasks" USING btree ("client_user_id","created_at");
CREATE POLICY "quickwork_availability_service_select" ON "quickwork_availability" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "quickwork_availability_service_insert" ON "quickwork_availability" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "quickwork_availability_service_update" ON "quickwork_availability" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "quickwork_tasks_service_select" ON "quickwork_tasks" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "quickwork_tasks_service_insert" ON "quickwork_tasks" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "quickwork_tasks_service_update" ON "quickwork_tasks" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.quickwork_availability, public.quickwork_tasks FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.quickwork_availability, public.quickwork_tasks TO levav_app;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants
             WHERE table_name IN ('quickwork_availability', 'quickwork_tasks') AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: QuickWork tables are granted to anon/authenticated. Stop.';
  END IF;
END
$$;

COMMIT;
