-- Rollback for 0024_quickwork_pilot_agreement. Refuses once anyone has signed, because dropping the
-- columns would destroy the record of an agreement. Deploy the previous release first.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.quickwork_bookings WHERE client_signed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Levav: signed agreements exist. This rollback would delete them. Stop.';
  END IF;
END
$$;
ALTER TABLE public.quickwork_bookings
  DROP CONSTRAINT IF EXISTS quickwork_bookings_deposit_range,
  DROP COLUMN IF EXISTS client_phone, DROP COLUMN IF EXISTS agreement_version,
  DROP COLUMN IF EXISTS client_signed_name, DROP COLUMN IF EXISTS client_signed_at,
  DROP COLUMN IF EXISTS talent_signed_name, DROP COLUMN IF EXISTS talent_signed_at,
  DROP COLUMN IF EXISTS deposit_ngwee, DROP COLUMN IF EXISTS deposit_paid_at, DROP COLUMN IF EXISTS deposit_received_at;
COMMIT;
