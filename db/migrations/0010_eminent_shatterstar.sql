CREATE INDEX "profile_certifications_owner_user_idx" ON "profile_certifications" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "profile_education_owner_user_idx" ON "profile_education" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "profile_experiences_owner_user_idx" ON "profile_experiences" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "profile_links_owner_user_idx" ON "profile_links" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "profile_projects_owner_user_idx" ON "profile_projects" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "talents_career_role_idx" ON "talents" USING btree ("career_role_id");