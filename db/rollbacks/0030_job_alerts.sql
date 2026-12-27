-- Reverses 0030. Every job alert is lost. Release a server without it first.
BEGIN;
DROP TABLE IF EXISTS public.job_alert_emails;
DROP TABLE IF EXISTS public.job_alerts;
DROP TYPE IF EXISTS public.job_alert_frequency;
COMMIT;
