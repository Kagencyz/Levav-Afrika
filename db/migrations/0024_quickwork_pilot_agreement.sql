-- PDR-0041: signatures, a down payment paid directly between the two people, and a contact number
-- for clients while SMS checks are not switched on. Additive: older bookings keep nulls.
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_phone" varchar(20);--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "agreement_version" varchar(40);--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_signed_name" varchar(120);--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_signed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "talent_signed_name" varchar(120);--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "talent_signed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_ngwee" integer;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_received_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD CONSTRAINT "quickwork_bookings_deposit_range" CHECK ("quickwork_bookings"."deposit_ngwee" IS NULL OR "quickwork_bookings"."deposit_ngwee" BETWEEN 1 AND "quickwork_bookings"."price_ngwee");--> statement-breakpoint
-- What two people signed never changes afterwards, whatever the application does.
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
$$;--> statement-breakpoint
CREATE TRIGGER quickwork_bookings_signed_terms BEFORE UPDATE ON public.quickwork_bookings
  FOR EACH ROW EXECUTE FUNCTION public.quickwork_booking_signed_terms();
