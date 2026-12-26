-- Levav 28: production deploy of migration 0023 (practice weeks, PDR-0039). Requires 0021 and 0022.
-- Adds one enum value and three empty tables; changes no existing row. APPLIED to levav-talent-platform on 24 Dec 2026 with owner approval. For any other database: run only with
-- owner approval, and before the server release that uses it.
-- The enum value is added outside the transaction and stays if the rest is rolled back; it is harmless.
ALTER TYPE "public"."ai_feature" ADD VALUE IF NOT EXISTS 'levav28';

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.app_current_user_id()') IS NULL OR to_regprocedure('public.levav28_append_only()') IS NULL THEN
    RAISE EXCEPTION 'Levav: migrations 0021 and 0022 must be applied first. Stop.';
  END IF;
  IF to_regclass('public.levav28_weeks') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0023 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TABLE "levav28_week_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"week_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"day" integer NOT NULL,
	"option_id" text NOT NULL,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "levav28_week_answers_outcome_known" CHECK ("levav28_week_answers"."outcome" in ('sound', 'partial', 'unsound'))
);
ALTER TABLE "levav28_week_answers" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "levav28_week_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"week_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"day" integer NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "levav28_week_days_range" CHECK ("levav28_week_days"."day" between 1 and 5)
);
ALTER TABLE "levav28_week_days" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "levav28_weeks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source" text NOT NULL,
	"pack_id" text,
	"seniority" text NOT NULL,
	"setting" jsonb NOT NULL,
	"model" text,
	"consent_version" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "levav28_weeks_source_complete" CHECK (("levav28_weeks"."source" = 'generated' and "levav28_weeks"."pack_id" is null and "levav28_weeks"."model" is not null and "levav28_weeks"."consent_version" is not null)
        or ("levav28_weeks"."source" = 'scripted' and "levav28_weeks"."pack_id" is not null and "levav28_weeks"."model" is null)),
	CONSTRAINT "levav28_weeks_seniority_known" CHECK ("levav28_weeks"."seniority" in ('starting', 'doing', 'supervising', 'heading'))
);
ALTER TABLE "levav28_weeks" ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX "levav28_week_answers_once" ON "levav28_week_answers" USING btree ("week_id","user_id","day");
CREATE UNIQUE INDEX "levav28_week_days_once" ON "levav28_week_days" USING btree ("week_id","user_id","day");
CREATE UNIQUE INDEX "levav28_weeks_owner_key" ON "levav28_weeks" USING btree ("id","user_id");
ALTER TABLE "levav28_week_answers" ADD CONSTRAINT "levav28_week_answers_day_fk" FOREIGN KEY ("week_id","user_id","day") REFERENCES "public"."levav28_week_days"("week_id","user_id","day") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "levav28_week_days" ADD CONSTRAINT "levav28_week_days_week_fk" FOREIGN KEY ("week_id","user_id") REFERENCES "public"."levav28_weeks"("id","user_id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "levav28_weeks" ADD CONSTRAINT "levav28_weeks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "levav28_weeks_user_created_idx" ON "levav28_weeks" USING btree ("user_id","created_at");
CREATE POLICY "levav28_week_answers_owner_select" ON "levav28_week_answers" AS PERMISSIVE FOR SELECT TO "levav_app" USING ("levav28_week_answers"."user_id" = app_current_user_id());
CREATE POLICY "levav28_week_answers_owner_insert" ON "levav28_week_answers" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK ("levav28_week_answers"."user_id" = app_current_user_id());
CREATE POLICY "levav28_week_days_owner_select" ON "levav28_week_days" AS PERMISSIVE FOR SELECT TO "levav_app" USING ("levav28_week_days"."user_id" = app_current_user_id());
CREATE POLICY "levav28_week_days_owner_insert" ON "levav28_week_days" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK ("levav28_week_days"."user_id" = app_current_user_id());
CREATE POLICY "levav28_weeks_owner_select" ON "levav28_weeks" AS PERMISSIVE FOR SELECT TO "levav_app" USING ("levav28_weeks"."user_id" = app_current_user_id());
CREATE POLICY "levav28_weeks_owner_insert" ON "levav28_weeks" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK ("levav28_weeks"."user_id" = app_current_user_id());
-- Insert-only for the app role; levav28_append_only (migration 0021) refuses UPDATE and TRUNCATE for every role.
REVOKE ALL ON public.levav28_weeks FROM public, anon, authenticated;
GRANT SELECT, INSERT ON public.levav28_weeks TO levav_app;
CREATE TRIGGER levav28_weeks_no_update BEFORE UPDATE ON public.levav28_weeks
  FOR EACH ROW EXECUTE FUNCTION public.levav28_append_only();
CREATE TRIGGER levav28_weeks_no_truncate BEFORE TRUNCATE ON public.levav28_weeks
  FOR EACH STATEMENT EXECUTE FUNCTION public.levav28_append_only();
REVOKE ALL ON public.levav28_week_days FROM public, anon, authenticated;
GRANT SELECT, INSERT ON public.levav28_week_days TO levav_app;
CREATE TRIGGER levav28_week_days_no_update BEFORE UPDATE ON public.levav28_week_days
  FOR EACH ROW EXECUTE FUNCTION public.levav28_append_only();
CREATE TRIGGER levav28_week_days_no_truncate BEFORE TRUNCATE ON public.levav28_week_days
  FOR EACH STATEMENT EXECUTE FUNCTION public.levav28_append_only();
REVOKE ALL ON public.levav28_week_answers FROM public, anon, authenticated;
GRANT SELECT, INSERT ON public.levav28_week_answers TO levav_app;
CREATE TRIGGER levav28_week_answers_no_update BEFORE UPDATE ON public.levav28_week_answers
  FOR EACH ROW EXECUTE FUNCTION public.levav28_append_only();
CREATE TRIGGER levav28_week_answers_no_truncate BEFORE TRUNCATE ON public.levav28_week_answers
  FOR EACH STATEMENT EXECUTE FUNCTION public.levav28_append_only();
COMMIT;
