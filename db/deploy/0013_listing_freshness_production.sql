-- Levav listing freshness: production deploy of migration 0013 (PDR-0029).
-- Two columns, one check and one index on jobs; audit log actor may be null for system actions only.
-- No existing data changes. Runs as ONE transaction.
-- Rollback:
--   ALTER TABLE public.job_audit_log DROP CONSTRAINT job_audit_actor_required;
--   ALTER TABLE public.job_audit_log ALTER COLUMN actor_user_id SET NOT NULL;  -- only possible while no auto-close rows exist
--   DROP INDEX public.jobs_curated_check_idx;
--   ALTER TABLE public.jobs DROP CONSTRAINT jobs_source_misses_non_negative, DROP COLUMN source_misses, DROP COLUMN source_checked_at;

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.job_sources') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0012 (job sources) is not applied to this database. Stop.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name = 'source_checked_at') THEN
    RAISE EXCEPTION 'Levav: 0013 is already applied. Nothing to do.';
  END IF;
END
$$;

ALTER TABLE "job_audit_log" ALTER COLUMN "actor_user_id" DROP NOT NULL;
ALTER TABLE "jobs" ADD COLUMN "source_checked_at" timestamp with time zone;
ALTER TABLE "jobs" ADD COLUMN "source_misses" integer DEFAULT 0 NOT NULL;
CREATE INDEX "jobs_curated_check_idx" ON "jobs" USING btree ("source","status","source_checked_at");
ALTER TABLE "job_audit_log" ADD CONSTRAINT "job_audit_actor_required" CHECK ("job_audit_log"."actor_user_id" IS NOT NULL OR "job_audit_log"."action" IN ('job.auto_close'));
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_source_misses_non_negative" CHECK ("jobs"."source_misses" >= 0);

COMMIT;
