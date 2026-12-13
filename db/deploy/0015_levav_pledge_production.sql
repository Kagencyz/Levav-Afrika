-- Levav Pledge: production deploy of migration 0015 (PDR-0032).
-- Adds the pledge_signatures table (one row per member per pledge version). No existing data changes.
-- Runs as ONE transaction: if anything fails, nothing changes.
-- Rollback (after rolling the app back): DROP TABLE public.pledge_signatures;

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.job_drafts') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0014 (morning scout) is not applied to this database. Stop.';
  END IF;
  IF to_regclass('public.pledge_signatures') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0015 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TABLE "pledge_signatures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"version" varchar(20) NOT NULL,
	"signed_name" varchar(120) NOT NULL,
	"signed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pledge_signatures_name_not_blank" CHECK (length(trim("pledge_signatures"."signed_name")) >= 2)
);

ALTER TABLE "pledge_signatures" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pledge_signatures" ADD CONSTRAINT "pledge_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "pledge_signatures_user_version_unique" ON "pledge_signatures" USING btree ("user_id","version");
CREATE POLICY "pledge_signatures_service_select" ON "pledge_signatures" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "pledge_signatures_service_insert" ON "pledge_signatures" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
REVOKE ALL ON public.pledge_signatures FROM public, anon, authenticated;
GRANT SELECT, INSERT ON public.pledge_signatures TO levav_app;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_name = 'pledge_signatures' AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: pledge_signatures is granted to anon/authenticated. Stop.';
  END IF;
END
$$;

COMMIT;
