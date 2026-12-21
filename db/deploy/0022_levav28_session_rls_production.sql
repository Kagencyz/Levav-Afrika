-- Levav 28: production deploy of migration 0022 (session-scoped row policies). Requires 0021.
-- No data changes. NOT APPLIED: run only with owner approval, after the server release that sets the
-- verified user per transaction (server/lib/levav28/session.ts) is live.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.levav28_attempts') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0021 (Levav 28 attempts) is not applied to this database. Stop.';
  END IF;
  IF to_regprocedure('public.app_current_user_id()') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0022 is already applied. Nothing to do.';
  END IF;
END
$$;

-- Levav 28: the app role reads and writes only its own attempts and confirmations. The user is set per
-- transaction from the verified session (set_config('app.user_id', ..., true)). With no user set, the
-- function returns NULL and the policies match nothing, so the default is to deny (fail closed).
CREATE OR REPLACE FUNCTION public.app_current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;
REVOKE ALL ON FUNCTION public.app_current_user_id() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_current_user_id() TO levav_app;
ALTER POLICY "levav28_attempts_service_select" ON "levav28_attempts" TO levav_app USING ("levav28_attempts"."user_id" = app_current_user_id());
ALTER POLICY "levav28_attempts_service_insert" ON "levav28_attempts" TO levav_app WITH CHECK ("levav28_attempts"."user_id" = app_current_user_id());
ALTER POLICY "levav28_level_confirmations_service_select" ON "levav28_level_confirmations" TO levav_app USING ("levav28_level_confirmations"."user_id" = app_current_user_id());
ALTER POLICY "levav28_level_confirmations_service_insert" ON "levav28_level_confirmations" TO levav_app WITH CHECK ("levav28_level_confirmations"."user_id" = app_current_user_id());
COMMIT;
