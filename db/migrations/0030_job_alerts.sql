CREATE TYPE "public"."job_alert_frequency" AS ENUM('daily', 'weekly', 'monthly');--> statement-breakpoint
CREATE TABLE "job_alert_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"alert_id" uuid NOT NULL,
	"kind" varchar(10) NOT NULL,
	"status" "application_email_status" DEFAULT 'sending' NOT NULL,
	"covered_before" timestamp with time zone,
	"emailed_before" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_alert_emails_kind_known" CHECK ("job_alert_emails"."kind" in ('confirm', 'digest'))
);
--> statement-breakpoint
ALTER TABLE "job_alert_emails" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255),
	"address_key" varchar(64) NOT NULL,
	"token" varchar(64) NOT NULL,
	"stop_token" varchar(64) NOT NULL,
	"category" varchar(100),
	"employment_type" varchar(20),
	"province" varchar(80),
	"frequency" "job_alert_frequency" NOT NULL,
	"confirmed_at" timestamp with time zone,
	"covered_until" timestamp with time zone,
	"last_emailed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"stopped_at" timestamp with time zone,
	"refused_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_alerts_address_kept_only_while_live" CHECK (("job_alerts"."stopped_at" is null) = ("job_alerts"."email" is not null)),
	CONSTRAINT "job_alerts_email_lower" CHECK ("job_alerts"."email" = lower("job_alerts"."email")),
	CONSTRAINT "job_alerts_confirmed_has_start" CHECK ("job_alerts"."confirmed_at" is null or "job_alerts"."covered_until" is not null)
);
--> statement-breakpoint
ALTER TABLE "job_alerts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "job_alert_emails" ADD CONSTRAINT "job_alert_emails_alert_id_job_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."job_alerts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_alert_emails_created_idx" ON "job_alert_emails" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "job_alert_emails_alert_idx" ON "job_alert_emails" USING btree ("alert_id");--> statement-breakpoint
CREATE UNIQUE INDEX "job_alerts_token_unique" ON "job_alerts" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "job_alerts_stop_token_unique" ON "job_alerts" USING btree ("stop_token");--> statement-breakpoint
CREATE INDEX "job_alerts_address_key_idx" ON "job_alerts" USING btree ("address_key");--> statement-breakpoint
CREATE UNIQUE INDEX "job_alerts_live_unique" ON "job_alerts" USING btree ("email",coalesce("category", ''),coalesce("employment_type", ''),coalesce("province", '')) WHERE "job_alerts"."stopped_at" is null;--> statement-breakpoint
CREATE INDEX "job_alerts_due_idx" ON "job_alerts" USING btree ("last_emailed_at") WHERE "job_alerts"."stopped_at" is null and "job_alerts"."confirmed_at" is not null;--> statement-breakpoint
CREATE POLICY "job_alert_emails_service_select" ON "job_alert_emails" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_alert_emails_service_insert" ON "job_alert_emails" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_alert_emails_service_update" ON "job_alert_emails" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_alerts_service_select" ON "job_alerts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "job_alerts_service_insert" ON "job_alerts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "job_alerts_service_update" ON "job_alerts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
REVOKE ALL ON public.job_alerts, public.job_alert_emails FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.job_alerts, public.job_alert_emails TO levav_app;
