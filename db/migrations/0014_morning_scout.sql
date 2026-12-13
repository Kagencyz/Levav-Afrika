-- PDR-0030: the automatic morning scout. Adds feed sources, a drafts queue, and lets the
-- system (no member) record scout AI usage, enforced by a check. Additive apart from that relaxation.
CREATE TYPE "public"."job_draft_status" AS ENUM('queued', 'pending', 'published', 'skipped', 'failed');--> statement-breakpoint
CREATE TYPE "public"."job_source_listing" AS ENUM('page', 'feed');--> statement-breakpoint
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
--> statement-breakpoint
ALTER TABLE "job_drafts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_usage" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "listing_type" "job_source_listing" DEFAULT 'page' NOT NULL;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "jobs_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "last_error" varchar(60);--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "last_error_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job_drafts" ADD CONSTRAINT "job_drafts_source_id_job_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."job_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_drafts" ADD CONSTRAINT "job_drafts_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_drafts_advert_url_unique" ON "job_drafts" USING btree ("advert_url");--> statement-breakpoint
CREATE INDEX "job_drafts_status_idx" ON "job_drafts" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_required" CHECK ("ai_usage"."user_id" IS NOT NULL OR "ai_usage"."feature" IN ('job_check', 'job_read'));--> statement-breakpoint
CREATE POLICY "job_drafts_service_select" ON "job_drafts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_drafts_service_insert" ON "job_drafts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_drafts_service_update" ON "job_drafts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Only the app role touches the queue (same pattern as 0011/0012). No DELETE: decisions stay explainable.
REVOKE ALL ON public.job_drafts FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.job_drafts TO levav_app;--> statement-breakpoint
-- Feeds checked by hand on 13 Dec 2026 (PDR-0030): a jobs-only feed and a mixed news feed.
INSERT INTO public.job_sources (name, kind, listing_url, listing_type, jobs_only) VALUES
	('Job Search Zambia', 'board', 'https://jobsearchzm.com/?feed=job_feed', 'feed', true),
	('Zambia Qualifications Authority (feed)', 'government', 'https://www.zaqa.gov.zm/feed/', 'feed', false)
ON CONFLICT (listing_url) DO NOTHING;
