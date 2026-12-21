-- Rollback for 0021_levav28_attempts. DESTROYS saved Levav 28 practice attempts, so it refuses to run
-- while any exist. Only with owner approval and a backup, and only before the feature is live for anyone.
-- Deploy the previous release first: the attempt writer reads and writes this table.
-- Runs as ONE transaction: the guard aborts everything, even without ON_ERROR_STOP.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.levav28_attempts') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.levav28_attempts) THEN
      RAISE EXCEPTION 'Levav: levav28_attempts has rows. Owner approval and a backup are required before this rollback.';
    END IF;
  END IF;
END
$$;
DROP TRIGGER IF EXISTS levav28_attempts_no_truncate ON public.levav28_attempts;
DROP TRIGGER IF EXISTS levav28_attempts_no_update ON public.levav28_attempts;
DROP FUNCTION IF EXISTS public.levav28_attempts_append_only();
DROP TABLE IF EXISTS public.levav28_attempts;

COMMIT;
