-- QuickWork pilot: production deploy of migration 0024 (signatures and down payment, PDR-0041).
-- Adds nine empty columns and one check to quickwork_bookings; changes no existing row.
-- Run only with owner approval, and BEFORE the server release that uses it.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.quickwork_bookings') IS NULL THEN
    RAISE EXCEPTION 'Levav: QuickWork bookings are missing. Stop.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'quickwork_bookings' AND column_name = 'agreement_version') THEN
    RAISE EXCEPTION 'Levav: 0024 is already applied. Nothing to do.';
  END IF;
END
$$;
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_phone" varchar(20);
ALTER TABLE "quickwork_bookings" ADD COLUMN "agreement_version" varchar(40);
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_signed_name" varchar(120);
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_signed_at" timestamp with time zone;
ALTER TABLE "quickwork_bookings" ADD COLUMN "talent_signed_name" varchar(120);
ALTER TABLE "quickwork_bookings" ADD COLUMN "talent_signed_at" timestamp with time zone;
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_ngwee" integer;
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_paid_at" timestamp with time zone;
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_received_at" timestamp with time zone;
ALTER TABLE "quickwork_bookings" ADD CONSTRAINT "quickwork_bookings_deposit_range" CHECK ("quickwork_bookings"."deposit_ngwee" IS NULL OR "quickwork_bookings"."deposit_ngwee" BETWEEN 1 AND "quickwork_bookings"."price_ngwee");
COMMIT;
