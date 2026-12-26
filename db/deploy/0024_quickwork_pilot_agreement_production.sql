-- QuickWork pilot: production deploy of migration 0024 (signatures and down payment, PDR-0041).
-- Adds nine empty columns, one check and one trigger to quickwork_bookings; changes no existing row.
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
CREATE FUNCTION public.quickwork_booking_signed_terms() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.client_signed_at IS NOT NULL AND (
    (NEW.client_signed_name, NEW.client_signed_at, NEW.agreement_version, NEW.price_ngwee, NEW.deposit_ngwee, NEW.title, NEW.details, NEW.done_means,
     NEW.starts_at, NEW.hours, NEW.province, NEW.town, NEW.remote, NEW.price_unit)
    IS DISTINCT FROM
    (OLD.client_signed_name, OLD.client_signed_at, OLD.agreement_version, OLD.price_ngwee, OLD.deposit_ngwee, OLD.title, OLD.details, OLD.done_means,
     OLD.starts_at, OLD.hours, OLD.province, OLD.town, OLD.remote, OLD.price_unit)
    OR (OLD.talent_signed_at IS NOT NULL AND (NEW.talent_signed_name, NEW.talent_signed_at) IS DISTINCT FROM (OLD.talent_signed_name, OLD.talent_signed_at))
  ) THEN
    RAISE EXCEPTION 'A signed agreement cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER quickwork_bookings_signed_terms BEFORE UPDATE ON public.quickwork_bookings
  FOR EACH ROW EXECUTE FUNCTION public.quickwork_booking_signed_terms();
COMMIT;
