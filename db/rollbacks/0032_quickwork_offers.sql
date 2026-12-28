-- Reverses 0032_quickwork_offers. Release a server without it first. Offers are lost; bookings made from them stay.
BEGIN;
DROP TABLE IF EXISTS public.quickwork_offers;
DROP TYPE IF EXISTS public.quickwork_offer_status;
COMMIT;
