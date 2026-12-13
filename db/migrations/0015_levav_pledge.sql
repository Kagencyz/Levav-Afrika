CREATE TABLE "pledge_signatures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"version" varchar(20) NOT NULL,
	"signed_name" varchar(120) NOT NULL,
	"signed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pledge_signatures_name_not_blank" CHECK (length(trim("pledge_signatures"."signed_name")) >= 2)
);
--> statement-breakpoint
ALTER TABLE "pledge_signatures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pledge_signatures" ADD CONSTRAINT "pledge_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pledge_signatures_user_version_unique" ON "pledge_signatures" USING btree ("user_id","version");--> statement-breakpoint
CREATE POLICY "pledge_signatures_service_select" ON "pledge_signatures" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "pledge_signatures_service_insert" ON "pledge_signatures" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
REVOKE ALL ON public.pledge_signatures FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT ON public.pledge_signatures TO levav_app;
