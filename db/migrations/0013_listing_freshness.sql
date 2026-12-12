-- PDR-0029: automatic freshness checks for curated listings. Additive only, plus one relaxation:
-- job_audit_log.actor_user_id may be null, but only for system actions ('job.auto_close'), enforced by a check.
-- levav_app already holds table-level SELECT, INSERT, UPDATE on jobs (0007), which covers the new columns.
ALTER TABLE "job_audit_log" ALTER COLUMN "actor_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "source_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "source_attempted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "source_misses" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "jobs_curated_check_idx" ON "jobs" USING btree ("source","status","source_attempted_at");--> statement-breakpoint
ALTER TABLE "job_audit_log" ADD CONSTRAINT "job_audit_actor_required" CHECK ("job_audit_log"."actor_user_id" IS NOT NULL OR "job_audit_log"."action" IN ('job.auto_close'));--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_source_misses_non_negative" CHECK ("jobs"."source_misses" >= 0);