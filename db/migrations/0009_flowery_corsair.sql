DROP POLICY "profile_certifications_delete_own" ON "profile_certifications" CASCADE;--> statement-breakpoint
DROP POLICY "profile_certifications_service_all" ON "profile_certifications" CASCADE;--> statement-breakpoint
DROP POLICY "profile_education_delete_own" ON "profile_education" CASCADE;--> statement-breakpoint
DROP POLICY "profile_education_service_all" ON "profile_education" CASCADE;--> statement-breakpoint
DROP POLICY "profile_experiences_delete_own" ON "profile_experiences" CASCADE;--> statement-breakpoint
DROP POLICY "profile_experiences_service_all" ON "profile_experiences" CASCADE;--> statement-breakpoint
DROP POLICY "profile_links_delete_own" ON "profile_links" CASCADE;--> statement-breakpoint
DROP POLICY "profile_links_service_all" ON "profile_links" CASCADE;--> statement-breakpoint
DROP POLICY "profile_projects_delete_own" ON "profile_projects" CASCADE;--> statement-breakpoint
DROP POLICY "profile_projects_service_all" ON "profile_projects" CASCADE;--> statement-breakpoint
CREATE POLICY "profile_certifications_service_select" ON "profile_certifications" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "profile_certifications_service_insert" ON "profile_certifications" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_certifications_service_update" ON "profile_certifications" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_education_service_select" ON "profile_education" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "profile_education_service_insert" ON "profile_education" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_education_service_update" ON "profile_education" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_experiences_service_select" ON "profile_experiences" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "profile_experiences_service_insert" ON "profile_experiences" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_experiences_service_update" ON "profile_experiences" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_links_service_select" ON "profile_links" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "profile_links_service_insert" ON "profile_links" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_links_service_update" ON "profile_links" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_projects_service_select" ON "profile_projects" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "profile_projects_service_insert" ON "profile_projects" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_projects_service_update" ON "profile_projects" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);