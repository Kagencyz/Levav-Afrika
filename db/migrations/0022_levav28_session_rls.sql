-- Levav 28: the app role reads and writes only its own attempts and confirmations. The user is set per
-- transaction from the verified session (set_config('app.user_id', ..., true)). With no user set, the
-- function returns NULL and the policies match nothing, so the default is to deny (fail closed).
CREATE OR REPLACE FUNCTION public.app_current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_current_user_id() FROM public, anon, authenticated;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_current_user_id() TO levav_app;--> statement-breakpoint
ALTER POLICY "levav28_attempts_service_select" ON "levav28_attempts" TO levav_app USING ("levav28_attempts"."user_id" = app_current_user_id());--> statement-breakpoint
ALTER POLICY "levav28_attempts_service_insert" ON "levav28_attempts" TO levav_app WITH CHECK ("levav28_attempts"."user_id" = app_current_user_id());--> statement-breakpoint
ALTER POLICY "levav28_level_confirmations_service_select" ON "levav28_level_confirmations" TO levav_app USING ("levav28_level_confirmations"."user_id" = app_current_user_id());--> statement-breakpoint
ALTER POLICY "levav28_level_confirmations_service_insert" ON "levav28_level_confirmations" TO levav_app WITH CHECK ("levav28_level_confirmations"."user_id" = app_current_user_id());