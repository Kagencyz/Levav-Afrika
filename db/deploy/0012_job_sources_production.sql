-- Levav job scout: production deploy of migration 0012_job_sources (PDR-0028).
-- Additive only: two enum values, one enum, one table, four seeded sources. No existing data changes.
-- Runs as ONE transaction: if anything fails, nothing changes.
-- (ALTER TYPE ... ADD VALUE is allowed in a transaction on Postgres 12+ because the new value is not used in it.)
-- Rollback (while the table holds nothing worth keeping):
--   DROP TABLE public.job_sources; DROP TYPE public.job_source_kind;
--   The 'job_check' and 'job_read' enum values cannot be dropped without recreating ai_feature; they are harmless if unused.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.ai_usage') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0011 (ai_usage) is not applied to this database. Stop.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'levav_app') THEN
    RAISE EXCEPTION 'Levav: role levav_app does not exist. Stop.';
  END IF;
  IF to_regclass('public.job_sources') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0012 is already applied. Nothing to do.';
  END IF;
END
$$;

ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'job_check';
ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'job_read';
CREATE TYPE "public"."job_source_kind" AS ENUM('board', 'employer', 'government', 'ngo');
CREATE TABLE "job_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(160) NOT NULL,
	"kind" "job_source_kind" NOT NULL,
	"listing_url" varchar(1000) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_found_count" integer,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_sources_https" CHECK ("job_sources"."listing_url" ~ '^https?://')
);
ALTER TABLE "job_sources" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "job_sources" ADD CONSTRAINT "job_sources_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
CREATE UNIQUE INDEX "job_sources_listing_url_unique" ON "job_sources" USING btree ("listing_url");
CREATE POLICY "job_sources_service_select" ON "job_sources" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "job_sources_service_insert" ON "job_sources" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "job_sources_service_update" ON "job_sources" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.job_sources FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.job_sources TO levav_app;
INSERT INTO public.job_sources (name, kind, listing_url) VALUES
	('Go Zambia Jobs', 'board', 'https://gozambiajobs.com/'),
	('United Nations in Zambia', 'ngo', 'https://zambia.un.org/en/jobs'),
	('UNICEF Zambia', 'ngo', 'https://www.unicef.org/zambia/job-vacancies'),
	('Zambia Qualifications Authority', 'government', 'https://www.zaqa.gov.zm/zaqa-vacancies/')
ON CONFLICT (listing_url) DO NOTHING;

-- Verify before committing.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_name = 'job_sources' AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: job_sources is granted to anon/authenticated. Stop.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_name = 'job_sources' AND grantee = 'levav_app' AND privilege_type NOT IN ('SELECT', 'INSERT', 'UPDATE')) THEN
    RAISE EXCEPTION 'Levav: levav_app has more than SELECT, INSERT, UPDATE on job_sources. Stop.';
  END IF;
  IF (SELECT count(*) FROM public.job_sources) <> 4 THEN
    RAISE EXCEPTION 'Levav: expected 4 seeded sources. Stop.';
  END IF;
END
$$;

COMMIT;
