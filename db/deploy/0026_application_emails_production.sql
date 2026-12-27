-- One-tap sending: production deploy of migration 0026 (PDR-0052).
-- Adds one type and one empty table; changes no existing row.
-- Run only with owner approval, and BEFORE the server release that uses it.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.application_emails') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0026 is already applied. Nothing to do.';
  END IF;
END
$$;
CREATE TYPE "public"."application_email_status" AS ENUM('sending', 'sent', 'failed', 'unknown');
CREATE TABLE "application_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"job_id" uuid,
	"job_title" varchar(300) NOT NULL,
	"employer_name" varchar(300) NOT NULL,
	"to_email" varchar(320) NOT NULL,
	"reply_to" varchar(320) NOT NULL,
	"subject" varchar(300) NOT NULL,
	"letter" text NOT NULL,
	"cv" jsonb NOT NULL,
	"status" "application_email_status" DEFAULT 'sending' NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"provider_id" varchar(120),
	"failure" varchar(120),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "application_emails" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "application_emails" ADD CONSTRAINT "application_emails_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "application_emails" ADD CONSTRAINT "application_emails_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE set null ON UPDATE no action;
CREATE UNIQUE INDEX "application_emails_user_job_unique" ON "application_emails" USING btree ("user_id","job_id");
CREATE INDEX "application_emails_attempted_idx" ON "application_emails" USING btree ("attempted_at");
CREATE POLICY "application_emails_service_select" ON "application_emails" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "application_emails_service_insert" ON "application_emails" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "application_emails_service_update" ON "application_emails" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.application_emails FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.application_emails TO levav_app;
COMMIT;
