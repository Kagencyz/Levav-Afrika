CREATE TABLE "age_confirmations" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "age_confirmations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "age_confirmations" ADD CONSTRAINT "age_confirmations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "age_confirmations_service_select" ON "age_confirmations" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "age_confirmations_service_insert" ON "age_confirmations" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
REVOKE ALL ON public.age_confirmations FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT ON public.age_confirmations TO levav_app;
