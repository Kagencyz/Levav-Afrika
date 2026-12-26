-- Levav 28 practice attempts: production deploy of migration 0021.
-- Adds levav28_level_confirmations and levav28_attempts (append-only). No existing data changes. No
-- readiness, WRI, evidence or domain-event change. APPLIED to levav-talent-platform on 24 Dec 2026 with owner approval. For any other database: run only with owner approval, in one transaction.
-- Reversal: deploy the previous release first, then db/rollbacks/0021_levav28_attempts.sql.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.age_confirmations') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0020 (age gate) is not applied to this database. Stop.';
  END IF;
  IF to_regclass('public.levav28_attempts') IS NOT NULL OR to_regclass('public.levav28_level_confirmations') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0021 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TABLE "levav28_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"confirmation_id" uuid NOT NULL,
	"mode" text DEFAULT 'practice' NOT NULL,
	"pack_id" text NOT NULL,
	"level" text NOT NULL,
	"day" integer NOT NULL,
	"event_id" text NOT NULL,
	"option_id" text NOT NULL,
	"kpi" text NOT NULL,
	"outcome" text NOT NULL,
	"dimensions" text[] NOT NULL,
	"runner_version" text NOT NULL,
	"follow_ups" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "levav28_attempts_mode_practice" CHECK ("levav28_attempts"."mode" = 'practice'),
	CONSTRAINT "levav28_attempts_pack_matches_level" CHECK (("levav28_attempts"."pack_id" = 'accountant.staff.v1' and "levav28_attempts"."level" in ('staff_accountant', 'senior_accountant'))
        or ("levav28_attempts"."pack_id" = 'accountant.head.v1' and "levav28_attempts"."level" = 'accounting_manager')
        or ("levav28_attempts"."pack_id" = 'stores.staff.v1' and "levav28_attempts"."level" = 'stores_supervisor')
        or ("levav28_attempts"."pack_id" = 'stores.head.v1' and "levav28_attempts"."level" = 'stores_manager')),
	CONSTRAINT "levav28_attempts_pack_known" CHECK ("levav28_attempts"."pack_id" in ('accountant.staff.v1', 'accountant.head.v1', 'stores.staff.v1', 'stores.head.v1')),
	CONSTRAINT "levav28_attempts_level_known" CHECK ("levav28_attempts"."level" in ('staff_accountant', 'senior_accountant', 'accounting_manager', 'stores_supervisor', 'stores_manager')),
	CONSTRAINT "levav28_attempts_day_range" CHECK ("levav28_attempts"."day" between 1 and 5),
	CONSTRAINT "levav28_attempts_outcome_known" CHECK ("levav28_attempts"."outcome" in ('sound', 'partial', 'unsound')),
	CONSTRAINT "levav28_attempts_dimensions_present" CHECK (cardinality("levav28_attempts"."dimensions") >= 1),
	CONSTRAINT "levav28_attempts_follow_ups_not_configured" CHECK ("levav28_attempts"."follow_ups" = 'not_configured')
);

ALTER TABLE "levav28_attempts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "levav28_level_confirmations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"level" text NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "levav28_level_confirmations_level_known" CHECK ("levav28_level_confirmations"."level" in ('staff_accountant', 'senior_accountant', 'accounting_manager', 'stores_supervisor', 'stores_manager'))
);

ALTER TABLE "levav28_level_confirmations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "levav28_attempts" ADD CONSTRAINT "levav28_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "levav28_level_confirmations" ADD CONSTRAINT "levav28_level_confirmations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "levav28_attempts_user_attempt_day_once" ON "levav28_attempts" USING btree ("user_id","attempt_id","day");
CREATE INDEX "levav28_attempts_user_recorded_idx" ON "levav28_attempts" USING btree ("user_id","recorded_at");
CREATE UNIQUE INDEX "levav28_level_confirmations_key" ON "levav28_level_confirmations" USING btree ("id","user_id","level");
ALTER TABLE "levav28_attempts" ADD CONSTRAINT "levav28_attempts_confirmation_fk" FOREIGN KEY ("confirmation_id","user_id","level") REFERENCES "public"."levav28_level_confirmations"("id","user_id","level") ON DELETE no action ON UPDATE no action;
CREATE POLICY "levav28_attempts_service_select" ON "levav28_attempts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "levav28_attempts_service_insert" ON "levav28_attempts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "levav28_level_confirmations_service_select" ON "levav28_level_confirmations" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "levav28_level_confirmations_service_insert" ON "levav28_level_confirmations" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
-- Both tables are insert-only for the app role: no UPDATE or DELETE grant, and the triggers below refuse
-- UPDATE and TRUNCATE for every role. Account deletion still cascades (ON DELETE cascade on user_id).
REVOKE ALL ON public.levav28_level_confirmations FROM public, anon, authenticated;
GRANT SELECT, INSERT ON public.levav28_level_confirmations TO levav_app;
REVOKE ALL ON public.levav28_attempts FROM public, anon, authenticated;
GRANT SELECT, INSERT ON public.levav28_attempts TO levav_app;
CREATE OR REPLACE FUNCTION public.levav28_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'levav28 records are append-only' USING ERRCODE = 'check_violation';
END
$$;
CREATE TRIGGER levav28_confirmations_no_update BEFORE UPDATE ON public.levav28_level_confirmations
  FOR EACH ROW EXECUTE FUNCTION public.levav28_append_only();
CREATE TRIGGER levav28_confirmations_no_truncate BEFORE TRUNCATE ON public.levav28_level_confirmations
  FOR EACH STATEMENT EXECUTE FUNCTION public.levav28_append_only();
CREATE TRIGGER levav28_attempts_no_update BEFORE UPDATE ON public.levav28_attempts
  FOR EACH ROW EXECUTE FUNCTION public.levav28_append_only();
CREATE TRIGGER levav28_attempts_no_truncate BEFORE TRUNCATE ON public.levav28_attempts
  FOR EACH STATEMENT EXECUTE FUNCTION public.levav28_append_only();

COMMIT;
