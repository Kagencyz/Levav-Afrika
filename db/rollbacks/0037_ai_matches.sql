-- Reverses 0037_ai_matches. Release a server without it first. Choices and readings are lost; matches work on words again.
-- The AI feature name 'job_match' stays: Postgres cannot drop one, and cost records may use it.
BEGIN;
DROP TABLE IF EXISTS public.job_readings;
DROP TABLE IF EXISTS public.ai_match_choices;
COMMIT;
