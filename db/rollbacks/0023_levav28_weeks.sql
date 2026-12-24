-- Rollback for 0023_levav28_weeks. DELETES every practice week and answer. Deploy the previous release
-- first. The ai_feature value 'levav28' stays: Postgres cannot drop an enum value, and usage rows may use it.
BEGIN;
DROP TABLE IF EXISTS public.levav28_week_answers;
DROP TABLE IF EXISTS public.levav28_week_days;
DROP TABLE IF EXISTS public.levav28_weeks;
COMMIT;
