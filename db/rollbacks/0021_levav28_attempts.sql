-- Rollback for 0021_levav28_attempts. DESTROYS every saved Levav 28 practice attempt.
-- Only before the feature is live for anyone, and only with owner approval. Deploy the previous
-- release first: the attempt writer reads and writes this table.
DROP TRIGGER IF EXISTS levav28_attempts_no_truncate ON public.levav28_attempts;
DROP TRIGGER IF EXISTS levav28_attempts_no_update ON public.levav28_attempts;
DROP FUNCTION IF EXISTS public.levav28_attempts_append_only();
DROP TABLE IF EXISTS public.levav28_attempts;
