-- Match alerts and letter polish: production deploy of migration 0025 (PDR-0046).
-- Adds one enum value and one empty table; changes no existing row.
-- Run only with owner approval, and BEFORE the server release that uses it.
-- The enum value is added outside the transaction and stays if the rest is rolled back; it is harmless.
ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'cover_letter';

BEGIN;
DO $$
BEGIN
  IF to_regclass('public.match_alerts') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0025 is already applied. Nothing to do.';
  END IF;
END
$$;
CREATE TABLE "match_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "match_alerts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "match_alerts" ADD CONSTRAINT "match_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "match_alerts" ADD CONSTRAINT "match_alerts_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "match_alerts_user_job_unique" ON "match_alerts" USING btree ("user_id","job_id");
CREATE INDEX "match_alerts_user_idx" ON "match_alerts" USING btree ("user_id","created_at");
CREATE POLICY "match_alerts_service_select" ON "match_alerts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "match_alerts_service_insert" ON "match_alerts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "match_alerts_service_update" ON "match_alerts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.match_alerts FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.match_alerts TO levav_app;
COMMIT;
