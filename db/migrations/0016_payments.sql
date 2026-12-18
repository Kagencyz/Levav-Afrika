CREATE TYPE "public"."mobile_operator" AS ENUM('mtn', 'airtel', 'zamtel');--> statement-breakpoint
CREATE TYPE "public"."payment_purpose" AS ENUM('featured_job', 'hire_credit', 'subscription', 'cv_extra', 'quickwork_booking');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('initiated', 'pending', 'awaiting_approval', 'successful', 'failed', 'needs_review');--> statement-breakpoint
CREATE TYPE "public"."payout_status" AS ENUM('initiated', 'pending', 'successful', 'failed', 'needs_review');--> statement-breakpoint
CREATE TABLE "payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(20) NOT NULL,
	"event_type" varchar(60) NOT NULL,
	"reference" varchar(64),
	"payload" jsonb NOT NULL,
	"payload_sha256" varchar(64) NOT NULL,
	"outcome" varchar(40) NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" varchar(64) NOT NULL,
	"provider" varchar(20) NOT NULL,
	"purpose" "payment_purpose" NOT NULL,
	"subject_id" uuid,
	"payer_user_id" uuid NOT NULL,
	"amount_ngwee" integer NOT NULL,
	"currency" varchar(3) DEFAULT 'ZMW' NOT NULL,
	"phone" varchar(20) NOT NULL,
	"operator" "mobile_operator" NOT NULL,
	"status" "payment_status" DEFAULT 'initiated' NOT NULL,
	"provider_id" varchar(80),
	"provider_reference" varchar(80),
	"fee_ngwee" integer,
	"failure_reason" varchar(200),
	"completed_at" timestamp with time zone,
	"fulfilled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_amount_positive" CHECK ("payments"."amount_ngwee" > 0)
);
--> statement-breakpoint
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" varchar(64) NOT NULL,
	"provider" varchar(20) NOT NULL,
	"subject_id" uuid,
	"recipient_user_id" uuid NOT NULL,
	"amount_ngwee" integer NOT NULL,
	"currency" varchar(3) DEFAULT 'ZMW' NOT NULL,
	"phone" varchar(20) NOT NULL,
	"operator" "mobile_operator" NOT NULL,
	"status" "payout_status" DEFAULT 'initiated' NOT NULL,
	"provider_id" varchar(80),
	"provider_reference" varchar(80),
	"fee_ngwee" integer,
	"failure_reason" varchar(200),
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payouts_amount_positive" CHECK ("payouts"."amount_ngwee" > 0)
);
--> statement-breakpoint
ALTER TABLE "payouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_payer_user_id_users_id_fk" FOREIGN KEY ("payer_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_events_payload_unique" ON "payment_events" USING btree ("provider","payload_sha256");--> statement-breakpoint
CREATE INDEX "payment_events_reference_idx" ON "payment_events" USING btree ("reference");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_reference_unique" ON "payments" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "payments_payer_idx" ON "payments" USING btree ("payer_user_id","created_at");--> statement-breakpoint
CREATE INDEX "payments_status_idx" ON "payments" USING btree ("status","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "payouts_reference_unique" ON "payouts" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "payouts_recipient_idx" ON "payouts" USING btree ("recipient_user_id","created_at");--> statement-breakpoint
CREATE POLICY "payment_events_service_select" ON "payment_events" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "payment_events_service_insert" ON "payment_events" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "payments_service_select" ON "payments" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "payments_service_insert" ON "payments" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "payments_service_update" ON "payments" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "payouts_service_select" ON "payouts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "payouts_service_insert" ON "payouts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "payouts_service_update" ON "payouts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
REVOKE ALL ON public.payments, public.payouts, public.payment_events FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.payments, public.payouts TO levav_app;--> statement-breakpoint
GRANT SELECT, INSERT ON public.payment_events TO levav_app;
