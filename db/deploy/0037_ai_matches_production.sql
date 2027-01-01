-- Matches read by AI: production deploy of 0037_ai_matches (PDR-0071).
-- Adds two empty tables and one AI feature name; changes no existing row. Run only with owner approval, BEFORE the server release.
BEGIN;
ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'job_match';
CREATE TABLE "ai_match_choices" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"consent_version" text NOT NULL,
	"agreed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"stopped_at" timestamp with time zone
);

ALTER TABLE "ai_match_choices" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "job_readings" (
	"user_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"profile_version" text NOT NULL,
	"job_version" text NOT NULL,
	"fit" text NOT NULL,
	"cv_words" varchar(200),
	"job_words" varchar(200),
	"check_words" varchar(200),
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_readings_pkey" PRIMARY KEY("user_id","job_id"),
	CONSTRAINT "job_readings_fit_known" CHECK ("job_readings"."fit" in ('strong', 'possible', 'none')),
	CONSTRAINT "job_readings_reason" CHECK ("job_readings"."fit" = 'none' or ("job_readings"."cv_words" is not null and "job_readings"."job_words" is not null))
);

ALTER TABLE "job_readings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_match_choices" ADD CONSTRAINT "ai_match_choices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "job_readings" ADD CONSTRAINT "job_readings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "job_readings" ADD CONSTRAINT "job_readings_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "job_readings_job_idx" ON "job_readings" USING btree ("job_id");
CREATE POLICY "ai_match_choices_service_select" ON "ai_match_choices" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "ai_match_choices_service_insert" ON "ai_match_choices" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "ai_match_choices_service_update" ON "ai_match_choices" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "job_readings_service_select" ON "job_readings" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "job_readings_service_insert" ON "job_readings" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "job_readings_service_update" ON "job_readings" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.ai_match_choices, public.job_readings FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ai_match_choices, public.job_readings TO levav_app;
COMMIT;
