-- Levav listing freshness: production deploy of migration 0013 (PDR-0029).
-- Three columns, one check and one index on jobs; the audit log actor may be null for 'job.auto_close' only.
-- No existing data changes. Runs as ONE transaction: if anything fails, nothing changes.
--
-- Rollback (in this order, as ONE transaction):
--   1. Roll the app back first, so nothing writes the new columns or 'job.auto_close'.
--   2. If any 'job.auto_close' rows exist, actor_user_id cannot be made NOT NULL again without deleting
--      that audit history. Do not delete it: leave step 3a out and keep the check (3b), which still
--      forces an actor on every other action.
--   3. BEGIN;
--      a. ALTER TABLE public.job_audit_log ALTER COLUMN actor_user_id SET NOT NULL;   -- only if no auto-close rows
--      b. ALTER TABLE public.job_audit_log DROP CONSTRAINT job_audit_actor_required;  -- only together with 3a
--      c. DROP INDEX public.jobs_curated_check_idx;
--      d. ALTER TABLE public.jobs DROP CONSTRAINT jobs_source_misses_non_negative,
--           DROP COLUMN source_misses, DROP COLUMN source_attempted_at, DROP COLUMN source_checked_at;
--      COMMIT;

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
ALTER TABLE "jobs" ADD COLUMN "source_attempted_at" timestamp with time zone;
ALTER TABLE "jobs" ADD COLUMN "source_misses" integer DEFAULT 0 NOT NULL;
CREATE INDEX "jobs_curated_check_idx" ON "jobs" USING btree ("source","status","source_attempted_at");
ALTER TABLE "job_audit_log" ADD CONSTRAINT "job_audit_actor_required" CHECK ("job_audit_log"."actor_user_id" IS NOT NULL OR "job_audit_log"."action" IN ('job.auto_close'));
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_source_misses_non_negative" CHECK ("jobs"."source_misses" >= 0);

COMMIT;
