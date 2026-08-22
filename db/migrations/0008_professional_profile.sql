CREATE TYPE "public"."profile_claim_state" AS ENUM('self_declared');--> statement-breakpoint
CREATE TYPE "public"."profile_visibility" AS ENUM('public', 'signed_in', 'private');--> statement-breakpoint
CREATE TABLE "profile_certifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"claim_state" "profile_claim_state" DEFAULT 'self_declared' NOT NULL,
	"visibility" "profile_visibility" DEFAULT 'private' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" varchar(255) NOT NULL,
	"issuer" varchar(255),
	"issued_at" date,
	"expires_at" date,
	"credential_url" varchar(500)
);
--> statement-breakpoint
ALTER TABLE "profile_certifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profile_education" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"claim_state" "profile_claim_state" DEFAULT 'self_declared' NOT NULL,
	"visibility" "profile_visibility" DEFAULT 'private' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"institution" varchar(255) NOT NULL,
	"qualification" varchar(255) NOT NULL,
	"field_of_study" varchar(255),
	"start_date" date,
	"end_date" date
);
--> statement-breakpoint
ALTER TABLE "profile_education" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profile_experiences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"claim_state" "profile_claim_state" DEFAULT 'self_declared' NOT NULL,
	"visibility" "profile_visibility" DEFAULT 'private' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"title" varchar(180) NOT NULL,
	"organisation" varchar(255) NOT NULL,
	"description" text,
	"start_date" date,
	"end_date" date,
	"current" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profile_experiences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profile_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"claim_state" "profile_claim_state" DEFAULT 'self_declared' NOT NULL,
	"visibility" "profile_visibility" DEFAULT 'private' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"label" varchar(120) NOT NULL,
	"url" varchar(500) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profile_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profile_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"claim_state" "profile_claim_state" DEFAULT 'self_declared' NOT NULL,
	"visibility" "profile_visibility" DEFAULT 'private' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"project_url" varchar(500),
	"started_at" date,
	"completed_at" date
);
--> statement-breakpoint
ALTER TABLE "profile_projects" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "profile_upload_limits" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"window_started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"upload_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "profile_upload_limits_count_nonnegative" CHECK ("profile_upload_limits"."upload_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "profile_upload_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "headline" varchar(180);--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "about" text;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "photo_key" varchar(500);--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "cover_image_key" varchar(500);--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "career_role_id" uuid;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "self_described_title" varchar(180);--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "basics_claim_state" "profile_claim_state" DEFAULT 'self_declared' NOT NULL;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "profile_visibility" "profile_visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "basics_visibility" "profile_visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "experience_visibility" "profile_visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "education_visibility" "profile_visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "projects_visibility" "profile_visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "certifications_visibility" "profile_visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "talents" ADD COLUMN "links_visibility" "profile_visibility" DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "profile_certifications" ADD CONSTRAINT "profile_certifications_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_certifications" ADD CONSTRAINT "profile_certifications_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_education" ADD CONSTRAINT "profile_education_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_education" ADD CONSTRAINT "profile_education_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_experiences" ADD CONSTRAINT "profile_experiences_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_experiences" ADD CONSTRAINT "profile_experiences_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_links" ADD CONSTRAINT "profile_links_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_links" ADD CONSTRAINT "profile_links_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_projects" ADD CONSTRAINT "profile_projects_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_projects" ADD CONSTRAINT "profile_projects_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_upload_limits" ADD CONSTRAINT "profile_upload_limits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "profile_certifications_talent_order_idx" ON "profile_certifications" USING btree ("talent_id","display_order");--> statement-breakpoint
CREATE INDEX "profile_education_talent_order_idx" ON "profile_education" USING btree ("talent_id","display_order");--> statement-breakpoint
CREATE INDEX "profile_experiences_talent_order_idx" ON "profile_experiences" USING btree ("talent_id","display_order");--> statement-breakpoint
CREATE INDEX "profile_links_talent_order_idx" ON "profile_links" USING btree ("talent_id","display_order");--> statement-breakpoint
CREATE INDEX "profile_projects_talent_order_idx" ON "profile_projects" USING btree ("talent_id","display_order");--> statement-breakpoint
ALTER TABLE "talents" ADD CONSTRAINT "talents_career_role_id_career_roles_id_fk" FOREIGN KEY ("career_role_id") REFERENCES "public"."career_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "profile_certifications_select_own" ON "profile_certifications" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("profile_certifications"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_certifications_insert_own" ON "profile_certifications" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("profile_certifications"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_certifications_update_own" ON "profile_certifications" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("profile_certifications"."owner_user_id" = (select auth.uid())) WITH CHECK ("profile_certifications"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_certifications_delete_own" ON "profile_certifications" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("profile_certifications"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_certifications_service_all" ON "profile_certifications" AS PERMISSIVE FOR ALL TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_education_select_own" ON "profile_education" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("profile_education"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_education_insert_own" ON "profile_education" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("profile_education"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_education_update_own" ON "profile_education" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("profile_education"."owner_user_id" = (select auth.uid())) WITH CHECK ("profile_education"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_education_delete_own" ON "profile_education" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("profile_education"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_education_service_all" ON "profile_education" AS PERMISSIVE FOR ALL TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_experiences_select_own" ON "profile_experiences" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("profile_experiences"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_experiences_insert_own" ON "profile_experiences" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("profile_experiences"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_experiences_update_own" ON "profile_experiences" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("profile_experiences"."owner_user_id" = (select auth.uid())) WITH CHECK ("profile_experiences"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_experiences_delete_own" ON "profile_experiences" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("profile_experiences"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_experiences_service_all" ON "profile_experiences" AS PERMISSIVE FOR ALL TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_links_select_own" ON "profile_links" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("profile_links"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_links_insert_own" ON "profile_links" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("profile_links"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_links_update_own" ON "profile_links" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("profile_links"."owner_user_id" = (select auth.uid())) WITH CHECK ("profile_links"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_links_delete_own" ON "profile_links" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("profile_links"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_links_service_all" ON "profile_links" AS PERMISSIVE FOR ALL TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_projects_select_own" ON "profile_projects" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("profile_projects"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_projects_insert_own" ON "profile_projects" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("profile_projects"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_projects_update_own" ON "profile_projects" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("profile_projects"."owner_user_id" = (select auth.uid())) WITH CHECK ("profile_projects"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_projects_delete_own" ON "profile_projects" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("profile_projects"."owner_user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "profile_projects_service_all" ON "profile_projects" AS PERMISSIVE FOR ALL TO "levav_app" USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY "profile_upload_limits_service_select" ON "profile_upload_limits" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "profile_upload_limits_service_insert" ON "profile_upload_limits" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "profile_upload_limits_service_update" ON "profile_upload_limits" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Preserve every legacy category verbatim. Exact taxonomy matches gain a
-- canonical role as well; unmatched local titles remain self-described.
UPDATE "talents" AS talent
SET
  "self_described_title" = COALESCE(talent."self_described_title", talent."category"),
  "career_role_id" = COALESCE(
    talent."career_role_id",
    (
      SELECT role."id"
      FROM "career_roles" AS role
      WHERE role."active" = true
        AND lower(role."name") = lower(talent."category")
      ORDER BY role."version" DESC
      LIMIT 1
    )
  );
--> statement-breakpoint
-- The legacy free-text category has now been preserved in
-- self_described_title and, where exact, mapped to career_role_id.
ALTER TABLE "talents" DROP COLUMN "category";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON
  public.profile_experiences,
  public.profile_education,
  public.profile_projects,
  public.profile_certifications,
  public.profile_links
TO levav_app;
GRANT SELECT, INSERT, UPDATE ON public.profile_upload_limits TO levav_app;
REVOKE ALL ON public.profile_upload_limits FROM anon, authenticated;
REVOKE DELETE, TRUNCATE ON public.profile_upload_limits FROM levav_app;
-- DELETE and TRUNCATE are intentionally unavailable through table grants.
-- Owner-scoped deletion goes through delete_owned_profile_item below; TRUNCATE
-- bypasses row-level security entirely and must never be exposed to API roles.
REVOKE DELETE, TRUNCATE ON
  public.profile_experiences,
  public.profile_education,
  public.profile_projects,
  public.profile_certifications,
  public.profile_links
FROM anon, authenticated, levav_app;
--> statement-breakpoint
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('profile-images', 'profile-images', false, 5242880, ARRAY['image/jpeg','image/png'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
--> statement-breakpoint
ALTER POLICY profile_experiences_insert_own ON public.profile_experiences WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_education_insert_own ON public.profile_education WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_projects_insert_own ON public.profile_projects WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_certifications_insert_own ON public.profile_certifications WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_links_insert_own ON public.profile_links WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_experiences_update_own ON public.profile_experiences USING (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid()))) WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_education_update_own ON public.profile_education USING (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid()))) WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_projects_update_own ON public.profile_projects USING (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid()))) WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_certifications_update_own ON public.profile_certifications USING (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid()))) WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
ALTER POLICY profile_links_update_own ON public.profile_links USING (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid()))) WITH CHECK (owner_user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.talents t WHERE t.id = talent_id AND t.user_id = (select auth.uid())));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.delete_owned_profile_item(item_table text, item_id uuid, owner_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE deleted_count integer;
BEGIN
  IF item_table NOT IN ('profile_experiences','profile_education','profile_projects','profile_certifications','profile_links') THEN RETURN false; END IF;
  EXECUTE format('DELETE FROM public.%I WHERE id = $1 AND owner_user_id = $2', item_table) USING item_id, owner_id;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count = 1;
END;
$$;
REVOKE ALL ON FUNCTION public.delete_owned_profile_item(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_owned_profile_item(text, uuid, uuid) TO levav_app;
