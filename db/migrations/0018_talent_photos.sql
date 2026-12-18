CREATE TYPE "public"."talent_photo_status" AS ENUM('pending', 'approved', 'rejected', 'removed');--> statement-breakpoint
CREATE TABLE "talent_photos" (
	"talent_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"image" "bytea",
	"sha256" varchar(64),
	"bytes" integer,
	"status" "talent_photo_status" DEFAULT 'pending' NOT NULL,
	"review_note" varchar(200),
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "talent_photos_bytes_present" CHECK (("talent_photos"."status" = 'removed') = ("talent_photos"."image" IS NULL)),
	CONSTRAINT "talent_photos_size" CHECK ("talent_photos"."bytes" IS NULL OR "talent_photos"."bytes" BETWEEN 1 AND 200000)
);
--> statement-breakpoint
ALTER TABLE "talent_photos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "talent_photos" ADD CONSTRAINT "talent_photos_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "talent_photos" ADD CONSTRAINT "talent_photos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "talent_photos" ADD CONSTRAINT "talent_photos_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "talent_photos_status_idx" ON "talent_photos" USING btree ("status","updated_at");--> statement-breakpoint
CREATE POLICY "talent_photos_service_select" ON "talent_photos" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "talent_photos_service_insert" ON "talent_photos" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "talent_photos_service_update" ON "talent_photos" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
REVOKE ALL ON public.talent_photos FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.talent_photos TO levav_app;