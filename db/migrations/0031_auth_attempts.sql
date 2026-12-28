CREATE TABLE "auth_attempts" (
	"key" varchar(64) PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "auth_attempts_count_sane" CHECK ("auth_attempts"."count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "auth_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "auth_attempts_expires_idx" ON "auth_attempts" USING btree ("expires_at");--> statement-breakpoint
CREATE POLICY "auth_attempts_service_select" ON "auth_attempts" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "auth_attempts_service_insert" ON "auth_attempts" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "auth_attempts_service_update" ON "auth_attempts" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "auth_attempts_service_delete" ON "auth_attempts" AS PERMISSIVE FOR DELETE TO "levav_app" USING ("auth_attempts"."expires_at" < now());--> statement-breakpoint
REVOKE ALL ON public.auth_attempts FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auth_attempts TO levav_app;--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.career_families, public.career_roles, public.industries, public.role_aliases FROM anon, authenticated;--> statement-breakpoint
REVOKE ALL ON public.taxonomy_audit_log, public.user_onboarding FROM anon, authenticated;
