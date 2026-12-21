-- Rollback for 0023_employer_search_profiles. Refuses if any saved profile exists, so no employer's
-- saved searches are destroyed by accident. Deploy the previous server release first. One transaction.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.employer_search_profiles') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.employer_search_profiles) THEN
    RAISE EXCEPTION 'Levav: employer_search_profiles has rows. Export or archive them before rolling back. Stop.';
  END IF;
END
$$;
DROP TABLE IF EXISTS public.employer_search_profiles;
COMMIT;
