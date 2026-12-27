-- Reverses 0026. Export the table first if any application was sent: it is the only record of what was sent.
BEGIN;
DROP TABLE IF EXISTS public.application_emails;
DROP TYPE IF EXISTS public.application_email_status;
COMMIT;
