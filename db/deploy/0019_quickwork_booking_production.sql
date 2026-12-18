-- QuickWork booking and phone check: production deploy of migration 0019 (PDR-0036).
-- Adds phone_verifications, phone_challenges, quickwork_bookings and quickwork_booking_events.
-- No existing data changes. Runs as ONE transaction: if anything fails, nothing changes.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.talent_photos') IS NULL THEN
    RAISE EXCEPTION 'Levav: migration 0018 (talent photos) is not applied to this database. Stop.';
  END IF;
  IF to_regclass('public.quickwork_bookings') IS NOT NULL THEN
    RAISE EXCEPTION 'Levav: 0019 is already applied. Nothing to do.';
  END IF;
END
$$;

CREATE TYPE "public"."quickwork_booking_status" AS ENUM('requested', 'accepted', 'declined', 'cancelled', 'started', 'no_show', 'done', 'completed', 'paid');
CREATE TABLE "phone_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"phone" varchar(20) NOT NULL,
	"code_hash" varchar(64) NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "phone_challenges" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "phone_verifications" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"phone" varchar(20) NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "phone_verifications" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "quickwork_booking_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"event" varchar(40) NOT NULL,
	"detail" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "quickwork_booking_events" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "quickwork_bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_user_id" uuid NOT NULL,
	"talent_id" uuid NOT NULL,
	"talent_user_id" uuid NOT NULL,
	"task_id" uuid,
	"title" varchar(160) NOT NULL,
	"details" text NOT NULL,
	"done_means" varchar(600) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"hours" integer NOT NULL,
	"province" varchar(80),
	"town" varchar(120),
	"remote" boolean DEFAULT false NOT NULL,
	"price_ngwee" integer NOT NULL,
	"price_unit" "quickwork_rate_unit" NOT NULL,
	"cancellation_policy" varchar(20) DEFAULT 'free_24h' NOT NULL,
	"payment_route" varchar(20) DEFAULT 'direct' NOT NULL,
	"status" "quickwork_booking_status" DEFAULT 'requested' NOT NULL,
	"decline_note" varchar(200),
	"responded_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_user_id" uuid,
	"cancelled_late" boolean DEFAULT false NOT NULL,
	"started_at" timestamp with time zone,
	"arrival_confirmed_at" timestamp with time zone,
	"no_show_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"client_paid_at" timestamp with time zone,
	"talent_received_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quickwork_bookings_price_positive" CHECK ("quickwork_bookings"."price_ngwee" > 0),
	CONSTRAINT "quickwork_bookings_hours" CHECK ("quickwork_bookings"."hours" BETWEEN 1 AND 744),
	CONSTRAINT "quickwork_bookings_place" CHECK ("quickwork_bookings"."remote" OR "quickwork_bookings"."province" IS NOT NULL),
	CONSTRAINT "quickwork_bookings_not_self" CHECK ("quickwork_bookings"."client_user_id" <> "quickwork_bookings"."talent_user_id")
);

ALTER TABLE "quickwork_bookings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "phone_challenges" ADD CONSTRAINT "phone_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "phone_verifications" ADD CONSTRAINT "phone_verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_booking_events" ADD CONSTRAINT "quickwork_booking_events_booking_id_quickwork_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."quickwork_bookings"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_booking_events" ADD CONSTRAINT "quickwork_booking_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "quickwork_bookings" ADD CONSTRAINT "quickwork_bookings_client_user_id_users_id_fk" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_bookings" ADD CONSTRAINT "quickwork_bookings_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_bookings" ADD CONSTRAINT "quickwork_bookings_talent_user_id_users_id_fk" FOREIGN KEY ("talent_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_bookings" ADD CONSTRAINT "quickwork_bookings_task_id_quickwork_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."quickwork_tasks"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "quickwork_bookings" ADD CONSTRAINT "quickwork_bookings_cancelled_by_user_id_users_id_fk" FOREIGN KEY ("cancelled_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
CREATE INDEX "phone_challenges_user_idx" ON "phone_challenges" USING btree ("user_id","created_at");
CREATE INDEX "phone_challenges_phone_idx" ON "phone_challenges" USING btree ("phone","created_at");
CREATE UNIQUE INDEX "phone_verifications_phone_unique" ON "phone_verifications" USING btree ("phone");
CREATE INDEX "quickwork_booking_events_booking_idx" ON "quickwork_booking_events" USING btree ("booking_id","at");
CREATE INDEX "quickwork_bookings_client_idx" ON "quickwork_bookings" USING btree ("client_user_id","created_at");
CREATE INDEX "quickwork_bookings_talent_idx" ON "quickwork_bookings" USING btree ("talent_user_id","created_at");
CREATE POLICY "phone_challenges_service_select" ON "phone_challenges" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "phone_challenges_service_insert" ON "phone_challenges" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "phone_challenges_service_update" ON "phone_challenges" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "phone_verifications_service_select" ON "phone_verifications" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "phone_verifications_service_insert" ON "phone_verifications" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "phone_verifications_service_update" ON "phone_verifications" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "quickwork_booking_events_service_select" ON "quickwork_booking_events" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "quickwork_booking_events_service_insert" ON "quickwork_booking_events" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "quickwork_booking_events_service_update" ON "quickwork_booking_events" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
CREATE POLICY "quickwork_bookings_service_select" ON "quickwork_bookings" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "quickwork_bookings_service_insert" ON "quickwork_bookings" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "quickwork_bookings_service_update" ON "quickwork_bookings" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.phone_verifications, public.phone_challenges, public.quickwork_bookings, public.quickwork_booking_events FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.phone_verifications, public.phone_challenges, public.quickwork_bookings TO levav_app;
GRANT SELECT, INSERT ON public.quickwork_booking_events TO levav_app;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants
             WHERE table_name IN ('phone_verifications', 'phone_challenges', 'quickwork_bookings', 'quickwork_booking_events')
               AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'Levav: booking tables are granted to anon/authenticated. Stop.';
  END IF;
END
$$;

COMMIT;
