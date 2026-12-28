ALTER TABLE "job_audit_log" DROP CONSTRAINT "job_audit_actor_required";--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "details_read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "details_attempted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "details_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "details_url" varchar(1000);--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "details_url_shown" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "job_audit_log" ADD CONSTRAINT "job_audit_actor_required" CHECK ("job_audit_log"."actor_user_id" IS NOT NULL OR "job_audit_log"."action" IN ('job.auto_close', 'job.auto_details'));