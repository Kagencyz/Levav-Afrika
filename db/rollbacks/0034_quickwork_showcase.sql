-- Reverses 0034_quickwork_showcase. Release a server without it first. Work samples and reviews are lost.
-- The notice kind 'review_received' stays: Postgres cannot drop one, and an unused value does nothing.
BEGIN;
DELETE FROM public.quickwork_notices WHERE kind = 'review_received';
DROP TABLE IF EXISTS public.quickwork_reviews;
DROP TABLE IF EXISTS public.quickwork_work_samples;
DROP TYPE IF EXISTS public.quickwork_review_completion;
DROP TYPE IF EXISTS public.quickwork_review_start;
DROP TYPE IF EXISTS public.quickwork_review_status;
DROP TYPE IF EXISTS public.work_sample_status;
COMMIT;
