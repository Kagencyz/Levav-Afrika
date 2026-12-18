-- Levav payments: production deploy of migration 0016 (PDR-0008, PDR-0034).
-- Adds payments, payouts and payment_events, and their enums. No existing data changes.
-- Runs as ONE transaction: if anything fails, nothing changes.
-- Rollback (after rolling the app back, and only while the tables hold no real money records):
--   DROP TABLE public.payment_events, public.payouts, public.payments;
--   DROP TYPE public.payment_purpose, public.payment_status, public.payout_status, public.mobile_operator;

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.pledge_signatures') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0015 (pledge) is not applied to this database. Stop.';
  END IF;
  IF to_regclass('public.payments') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0016 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TYPE "public"."mobile_operator" AS ENUM('mtn', 'airtel', 'zamtel');
CREATE TYPE "public"."payment_purpose" AS ENUM('featured_job', 'hire_credit', 'subscription', 'cv_extra', 'quickwork_booking');
CREATE TYPE "public"."payment_status" AS ENUM('initiated', 'pending', 'awaiting_approval', 'successful', 'failed', 'needs_review');
CREATE TYPE "public"."payout_status" AS ENUM('initiated', 'pending', 'successful', 'failed', 'needs_review');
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

ALTER TABLE "payment_events" ENABLE ROW LEVEL SECURITY;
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

ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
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

ALTER TABLE "payouts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments" ADD CONSTRAINT "payments_payer_user_id_users_id_fk" FOREIGN KEY ("payer_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
CREATE UNIQUE INDEX "payment_events_payload_unique" ON "payment_events" USING btree ("provider","payload_sha256");
CREATE INDEX "payment_events_reference_idx" ON "payment_events" USING btree ("reference");
CREATE UNIQUE INDEX "payments_reference_unique" ON "payments" USING btree ("reference");
CREATE INDEX "payments_payer_idx" ON "payments" USING btree ("payer_user_id","created_at");
CREATE INDEX "payments_status_idx" ON "payments" USING btree ("status","updated_at");
CREATE UNIQUE INDEX "payouts_reference_unique" ON "payouts" USING btree ("reference");
CREATE INDEX "payouts_recipient_idx" ON "payouts" USING btree ("recipient_user_id","created_at");
CREATE POLICY "payment_events_service_select" ON "payment_events" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "payment_events_service_insert" ON "payment_events" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "payments_service_select" ON "payments" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "payments_service_insert" ON "payments" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "payments_service_update" ON "payments" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "payouts_service_select" ON "payouts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "payouts_service_insert" ON "payouts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "payouts_service_update" ON "payouts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.payments, public.payouts, public.payment_events FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.payments, public.payouts TO levav_app;
GRANT SELECT, INSERT ON public.payment_events TO levav_app;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants
             WHERE table_name IN ('payments', 'payouts', 'payment_events') AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: payment tables are granted to anon/authenticated. Stop.';
  END IF;
END
$$;

COMMIT;
