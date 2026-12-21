-- Rollback for 0022_levav28_session_rls: restores the 0021 policies (any app-role session can read and
-- write every row of the two Levav 28 tables). Deploy the previous release first. Runs as one transaction.
BEGIN;
ALTER POLICY "levav28_attempts_service_select" ON public.levav28_attempts USING (true);
ALTER POLICY "levav28_attempts_service_insert" ON public.levav28_attempts WITH CHECK (true);
ALTER POLICY "levav28_level_confirmations_service_select" ON public.levav28_level_confirmations USING (true);
ALTER POLICY "levav28_level_confirmations_service_insert" ON public.levav28_level_confirmations WITH CHECK (true);
DROP FUNCTION IF EXISTS public.app_current_user_id();
COMMIT;
