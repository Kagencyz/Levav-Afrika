-- Rollback for 0023_levav28_weeks. Refuses while any practice week exists, because dropping the tables
-- would delete members' work: export or clear the rows first, with owner approval. Deploy the previous
-- release first. The ai_feature value 'levav28' stays: Postgres cannot drop an enum value, and usage rows may use it.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.levav28_weeks) THEN
    RAISE EXCEPTION 'Levav: practice weeks exist. This rollback would delete them. Stop.';
  END IF;
END
$$;
DROP TABLE IF EXISTS public.levav28_week_answers;
DROP TABLE IF EXISTS public.levav28_week_days;
DROP TABLE IF EXISTS public.levav28_weeks;
COMMIT;
