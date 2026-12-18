-- Talent photos: production deploy of migration 0018 (PDR-0035).
-- Adds talent_photos and its status enum. No existing data changes.
-- Runs as ONE transaction: if anything fails, nothing changes.
-- Rollback (after rolling the app back): DROP TABLE public.talent_photos; DROP TYPE public.talent_photo_status;

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.quickwork_availability') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0017 (QuickWork) is not applied to this database. Stop.';
  END IF;
  IF to_regclass('public.talent_photos') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0018 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TYPE "public"."talent_photo_status" AS ENUM('pending', 'approved', 'rejected', 'removed');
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

ALTER TABLE "talent_photos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "talent_photos" ADD CONSTRAINT "talent_photos_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "talent_photos" ADD CONSTRAINT "talent_photos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "talent_photos" ADD CONSTRAINT "talent_photos_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
CREATE INDEX "talent_photos_status_idx" ON "talent_photos" USING btree ("status","updated_at");
CREATE POLICY "talent_photos_service_select" ON "talent_photos" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "talent_photos_service_insert" ON "talent_photos" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "talent_photos_service_update" ON "talent_photos" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.talent_photos FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.talent_photos TO levav_app;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants
             WHERE table_name = 'talent_photos' AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: talent_photos is granted to anon/authenticated. Stop.';
  END IF;
END
$$;

COMMIT;
