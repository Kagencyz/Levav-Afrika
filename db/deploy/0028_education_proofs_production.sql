-- Certificates seen by Levav: production deploy of migration 0028 (PDR-0054).
-- Adds one type and one empty table; changes no existing row.
-- Run only with owner approval, and BEFORE the server release that uses it.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.education_proofs') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0028 is already applied. Nothing to do.';
  END IF;
END
$$;
CREATE TYPE "public"."education_proof_status" AS ENUM('pending', 'seen', 'rejected', 'removed');
CREATE TABLE "education_proofs" (
	"education_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"image" "bytea",
	"sha256" varchar(64),
	"version" uuid NOT NULL,
	"claim" jsonb NOT NULL,
	"status" "education_proof_status" DEFAULT 'pending' NOT NULL,
	"review_note" varchar(200),
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "education_proofs_image_only_pending" CHECK (("education_proofs"."status" = 'pending') = ("education_proofs"."image" IS NOT NULL)),
	CONSTRAINT "education_proofs_size" CHECK ("education_proofs"."image" IS NULL OR octet_length("education_proofs"."image") BETWEEN 1 AND 1500000)
);

ALTER TABLE "education_proofs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "education_proofs" ADD CONSTRAINT "education_proofs_education_id_talent_education_id_fk" FOREIGN KEY ("education_id") REFERENCES "public"."talent_education"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "education_proofs" ADD CONSTRAINT "education_proofs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "education_proofs" ADD CONSTRAINT "education_proofs_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
CREATE INDEX "education_proofs_status_idx" ON "education_proofs" USING btree ("status","updated_at");
CREATE INDEX "education_proofs_user_idx" ON "education_proofs" USING btree ("user_id","updated_at");
CREATE POLICY "education_proofs_service_select" ON "education_proofs" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "education_proofs_service_insert" ON "education_proofs" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "education_proofs_service_update" ON "education_proofs" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.education_proofs FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.education_proofs TO levav_app;
COMMIT;
