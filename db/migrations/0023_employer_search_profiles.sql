CREATE TABLE "employer_search_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"filters" jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employer_search_profiles_name_present" CHECK (length(btrim("employer_search_profiles"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "employer_search_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "employer_search_profiles" ADD CONSTRAINT "employer_search_profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employer_search_profiles" ADD CONSTRAINT "employer_search_profiles_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "employer_search_profiles_org_idx" ON "employer_search_profiles" USING btree ("organization_id","active");--> statement-breakpoint
CREATE POLICY "employer_search_profiles_service_select" ON "employer_search_profiles" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "employer_search_profiles_service_insert" ON "employer_search_profiles" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "employer_search_profiles_service_update" ON "employer_search_profiles" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
REVOKE ALL ON public.employer_search_profiles FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.employer_search_profiles TO levav_app;
