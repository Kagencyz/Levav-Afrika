-- Sign-in limits and unused browser rights: production deploy of migration 0031 (PDR-0061).
-- Adds one empty table; changes no existing row. Run only with owner approval, BEFORE the server release.
BEGIN;
CREATE TABLE "auth_attempts" (
	"key" varchar(64) PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_attempts_count_sane" CHECK ("auth_attempts"."count" >= 0)
);

ALTER TABLE "auth_attempts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_attempts_service_select" ON "auth_attempts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "auth_attempts_service_insert" ON "auth_attempts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "auth_attempts_service_update" ON "auth_attempts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.auth_attempts FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.auth_attempts TO levav_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.career_families, public.career_roles, public.industries, public.role_aliases FROM anon, authenticated;
REVOKE ALL ON public.taxonomy_audit_log, public.user_onboarding FROM anon, authenticated;
COMMIT;
