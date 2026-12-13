-- Levav morning scout: production deploy of migration 0014 (PDR-0030).
-- Adds two enums, two source columns, the job_drafts queue and two checked feed sources; lets scout AI
-- usage rows carry no member (scout features only, enforced by a check). No existing data changes.
-- Runs as ONE transaction: if anything fails, nothing changes.
-- Rollback (as ONE transaction, after rolling the app back):
--   DELETE FROM public.job_sources WHERE listing_type = 'feed';  -- only if nothing references them
--   DROP TABLE public.job_drafts; DROP TYPE public.job_draft_status;
--   ALTER TABLE public.job_sources DROP COLUMN last_error_at, DROP COLUMN last_error, DROP COLUMN jobs_only, DROP COLUMN listing_type; DROP TYPE public.job_source_listing;
--   ALTER TABLE public.ai_usage DROP CONSTRAINT ai_usage_user_required;
--   ALTER TABLE public.ai_usage ALTER COLUMN user_id SET NOT NULL;  -- only while no scout rows have a null user

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name = 'source_attempted_at') THEN
    RAISE EXCEPTION 'Levav: migration 0013 (listing freshness) is not applied to this database. Stop.';
  END IF;
  IF to_regclass('public.job_drafts') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0014 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TYPE "public"."job_draft_status" AS ENUM('queued', 'pending', 'published', 'skipped', 'failed');
CREATE TYPE "public"."job_source_listing" AS ENUM('page', 'feed');
CREATE TABLE "job_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid,
	"source_name" varchar(160) NOT NULL,
	"advert_url" varchar(1000) NOT NULL,
	"advert_title" varchar(300) NOT NULL,
	"status" "job_draft_status" DEFAULT 'queued' NOT NULL,
	"drafts" jsonb,
	"published_job_ids" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"page_url" varchar(1000),
	"error_code" varchar(60),
	"attempts" integer DEFAULT 0 NOT NULL,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_drafts_attempts_non_negative" CHECK ("job_drafts"."attempts" >= 0)
);
ALTER TABLE "job_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_usage" ALTER COLUMN "user_id" DROP NOT NULL;
ALTER TABLE "job_sources" ADD COLUMN "listing_type" "job_source_listing" DEFAULT 'page' NOT NULL;
ALTER TABLE "job_sources" ADD COLUMN "jobs_only" boolean DEFAULT false NOT NULL;
ALTER TABLE "job_sources" ADD COLUMN "last_error" varchar(60);
ALTER TABLE "job_sources" ADD COLUMN "last_error_at" timestamp with time zone;
ALTER TABLE "job_drafts" ADD CONSTRAINT "job_drafts_source_id_job_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."job_sources"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "job_drafts" ADD CONSTRAINT "job_drafts_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
CREATE UNIQUE INDEX "job_drafts_advert_url_unique" ON "job_drafts" USING btree ("advert_url");
CREATE INDEX "job_drafts_status_idx" ON "job_drafts" USING btree ("status","created_at");
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_required" CHECK ("ai_usage"."user_id" IS NOT NULL OR "ai_usage"."feature" IN ('job_check', 'job_read'));
CREATE POLICY "job_drafts_service_select" ON "job_drafts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "job_drafts_service_insert" ON "job_drafts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "job_drafts_service_update" ON "job_drafts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.job_drafts FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.job_drafts TO levav_app;
INSERT INTO public.job_sources (name, kind, listing_url, listing_type, jobs_only) VALUES
	('Job Search Zambia', 'board', 'https://jobsearchzm.com/?feed=job_feed', 'feed', true),
	('Zambia Qualifications Authority (feed)', 'government', 'https://www.zaqa.gov.zm/feed/', 'feed', false)
ON CONFLICT (listing_url) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_name = 'job_drafts' AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: job_drafts is granted to anon/authenticated. Stop.';
  END IF;
END
$$;

COMMIT;
