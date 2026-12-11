-- Levav AI usage log: production deploy of migration 0011_ai_usage (PDR-0026).
-- Additive only: two enums and one table. No existing data changes.
-- Runs as ONE transaction: if anything fails, nothing changes.
-- Rollback (only while the table is empty or its contents may be discarded):
--   DROP TABLE public.ai_usage; DROP TYPE public.ai_outcome; DROP TYPE public.ai_feature;

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.evidence_nodes') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0009 (evidence graph) is not applied to this database. Stop.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'levav_app') THEN
    RAISE EXCEPTION 'Levav: role levav_app does not exist. Stop.';
  END IF;
  IF to_regclass('public.ai_usage') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0011 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TYPE "public"."ai_feature" AS ENUM('cv_import');
CREATE TYPE "public"."ai_outcome" AS ENUM('started', 'ok', 'invalid_output', 'provider_error', 'rejected_input');
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"feature" "ai_feature" NOT NULL,
	"outcome" "ai_outcome" NOT NULL,
	"model" varchar(80) NOT NULL,
	"prompt_tokens" integer DEFAULT 0 NOT NULL,
	"completion_tokens" integer DEFAULT 0 NOT NULL,
	"cost_micro_usd" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_non_negative" CHECK ("prompt_tokens" >= 0 AND "completion_tokens" >= 0 AND "cost_micro_usd" >= 0)
);

ALTER TABLE "ai_usage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
CREATE INDEX "ai_usage_user_feature_idx" ON "ai_usage" USING btree ("user_id","feature","created_at");
CREATE POLICY "ai_usage_service_select" ON "ai_usage" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "ai_usage_service_insert" ON "ai_usage" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
-- Nobody but the app role touches this table; Supabase's default grants to
-- anon/authenticated would otherwise include DELETE and TRUNCATE (0007-0009 do the same).
REVOKE ALL ON public.ai_usage FROM public, anon, authenticated;
-- Append-only for the app role: read and insert, nothing else (0002 section 5).
GRANT SELECT, INSERT ON public.ai_usage TO levav_app;

-- Verify before committing: app role may only read and insert; nobody else has anything.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_name = 'ai_usage' AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: ai_usage is granted to anon/authenticated. Stop.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_name = 'ai_usage' AND grantee = 'levav_app' AND privilege_type NOT IN ('SELECT', 'INSERT')) THEN
    RAISE EXCEPTION 'Levav: levav_app has more than SELECT, INSERT on ai_usage. Stop.';
  END IF;
END
$$;

COMMIT;
