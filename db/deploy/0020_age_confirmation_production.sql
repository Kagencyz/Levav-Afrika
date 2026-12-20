-- Age confirmation gate: production deploy of migration 0020.
-- Adds age_confirmations (one insert-only row per member who confirms they are 18 or older).
-- No existing data changes. Runs as ONE transaction: if anything fails, nothing changes.
-- Reversal: deploy the previous release first, then DROP TABLE public.age_confirmations; the gate and the
-- visibility checks all read this table, so the table cannot be dropped while the new release is live.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.quickwork_booking_events') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0019 (QuickWork booking) is not applied to this database. Stop.';
  END IF;
  IF to_regclass('public.age_confirmations') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0020 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TABLE "age_confirmations" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "age_confirmations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "age_confirmations" ADD CONSTRAINT "age_confirmations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
CREATE POLICY "age_confirmations_service_select" ON "age_confirmations" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "age_confirmations_service_insert" ON "age_confirmations" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);

REVOKE ALL ON public.age_confirmations FROM public, anon, authenticated;
GRANT SELECT, INSERT ON public.age_confirmations TO levav_app;

-- Guard: the new table must not be readable or writable by anon or authenticated.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants
             WHERE table_schema = 'public' AND table_name = 'age_confirmations'
               AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: age_confirmations is granted to anon/authenticated. Stop.';
  END IF;
END
$$;

COMMIT;
