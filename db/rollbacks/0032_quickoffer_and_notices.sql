-- Reverses 0032_quickoffer_and_notices. Release a server without it first. Offers and notices are lost; bookings made from offers stay.
BEGIN;
DROP TABLE IF EXISTS public.quickwork_notices;
DROP TABLE IF EXISTS public.quickwork_offers;
DROP TYPE IF EXISTS public.quickwork_notice_kind;
DROP TYPE IF EXISTS public.quickwork_offer_status;
COMMIT;
