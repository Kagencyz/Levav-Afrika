-- PDR-0028: job scout. Listing pages the scout reads (admin-managed), and a
-- second AI feature for the usage log. Additive only.
ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'job_check';--> statement-breakpoint
ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'job_read';--> statement-breakpoint
CREATE TYPE "public"."job_source_kind" AS ENUM('board', 'employer', 'government', 'ngo');--> statement-breakpoint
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
--> statement-breakpoint
ALTER TABLE "job_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "job_sources" ADD CONSTRAINT "job_sources_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_sources_listing_url_unique" ON "job_sources" USING btree ("listing_url");--> statement-breakpoint
CREATE POLICY "job_sources_service_select" ON "job_sources" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_sources_service_insert" ON "job_sources" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_sources_service_update" ON "job_sources" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Only the app role touches this table (same pattern as 0011).
REVOKE ALL ON public.job_sources FROM public, anon, authenticated;--> statement-breakpoint
-- No DELETE: a source is paused, never removed, so past checks stay explainable.
GRANT SELECT, INSERT, UPDATE ON public.job_sources TO levav_app;--> statement-breakpoint
-- Starting sources, chosen with the owner (PDR-0028). Admins can pause or add more.
INSERT INTO public.job_sources (name, kind, listing_url) VALUES
	('Go Zambia Jobs', 'board', 'https://gozambiajobs.com/'),
	('United Nations in Zambia', 'ngo', 'https://zambia.un.org/en/jobs'),
	('UNICEF Zambia', 'ngo', 'https://www.unicef.org/zambia/job-vacancies'),
	('Zambia Qualifications Authority', 'government', 'https://www.zaqa.gov.zm/zaqa-vacancies/')
ON CONFLICT (listing_url) DO NOTHING;
