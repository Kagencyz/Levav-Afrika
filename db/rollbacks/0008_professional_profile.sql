-- WP-0103 rollback. The legacy category column is reconstructed from the
-- preserved self-described title before the taxonomy/profile fields are removed.
DROP FUNCTION IF EXISTS public.delete_owned_profile_item(text, uuid, uuid);
-- Supabase protects storage.buckets from direct SQL deletion because it can
-- orphan provider objects. The private profile-images bucket is deliberately
-- retained by this database rollback and must be removed through the Storage
-- API only after it has been emptied.
DROP TABLE IF EXISTS "profile_upload_limits";
DROP TABLE IF EXISTS "profile_links";
DROP TABLE IF EXISTS "profile_certifications";
DROP TABLE IF EXISTS "profile_projects";
DROP TABLE IF EXISTS "profile_education";
DROP TABLE IF EXISTS "profile_experiences";

ALTER TABLE "talents" DROP CONSTRAINT IF EXISTS "talents_career_role_id_career_roles_id_fk";
ALTER TABLE "talents" ADD COLUMN IF NOT EXISTS "category" varchar(120);
UPDATE "talents" SET "category" = left("self_described_title", 120)
WHERE "category" IS NULL AND "self_described_title" IS NOT NULL;
ALTER TABLE "talents"
  DROP COLUMN IF EXISTS "headline",
  DROP COLUMN IF EXISTS "about",
  DROP COLUMN IF EXISTS "photo_key",
  DROP COLUMN IF EXISTS "cover_image_key",
  DROP COLUMN IF EXISTS "career_role_id",
  DROP COLUMN IF EXISTS "self_described_title",
  DROP COLUMN IF EXISTS "basics_claim_state",
  DROP COLUMN IF EXISTS "profile_visibility",
  DROP COLUMN IF EXISTS "basics_visibility",
  DROP COLUMN IF EXISTS "experience_visibility",
  DROP COLUMN IF EXISTS "education_visibility",
  DROP COLUMN IF EXISTS "projects_visibility",
  DROP COLUMN IF EXISTS "certifications_visibility",
  DROP COLUMN IF EXISTS "links_visibility";

DROP TYPE IF EXISTS "profile_claim_state";
DROP TYPE IF EXISTS "profile_visibility";
