-- Full job details: production deploy of 0033_job_full_details (PDR-0065).
-- Adds five columns to jobs and allows one more system action in the audit log; changes no existing words.
-- Run only with owner approval, BEFORE the server release.
BEGIN;
ALTER TABLE "job_audit_log" DROP CONSTRAINT "job_audit_actor_required";
ALTER TABLE "jobs" ADD COLUMN "details_read_at" timestamp with time zone;
ALTER TABLE "jobs" ADD COLUMN "details_attempted_at" timestamp with time zone;
ALTER TABLE "jobs" ADD COLUMN "details_attempts" integer DEFAULT 0 NOT NULL;
ALTER TABLE "jobs" ADD COLUMN "details_url" varchar(1000);
ALTER TABLE "jobs" ADD COLUMN "details_url_shown" boolean DEFAULT false NOT NULL;
ALTER TABLE "job_audit_log" ADD CONSTRAINT "job_audit_actor_required" CHECK ("job_audit_log"."actor_user_id" IS NOT NULL OR "job_audit_log"."action" IN ('job.auto_close', 'job.auto_details'));
COMMIT;
