-- QuickOffer: production deploy of 0032_quickwork_offers (PDR-0063).
-- Adds one empty table; changes no existing row. Run only with owner approval, BEFORE the server release.
BEGIN;
CREATE TYPE "public"."quickwork_offer_status" AS ENUM('sent', 'withdrawn');
CREATE TABLE "quickwork_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"talent_id" uuid NOT NULL,
	"talent_user_id" uuid NOT NULL,
	"price_ngwee" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"message" varchar(600) NOT NULL,
	"status" "quickwork_offer_status" DEFAULT 'sent' NOT NULL,
	"booking_id" uuid,
	"client_emailed_at" timestamp with time zone,
	"talent_emailed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quickwork_offers_price_min" CHECK ("quickwork_offers"."price_ngwee" >= 100000)
);

ALTER TABLE "quickwork_offers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "quickwork_offers" ADD CONSTRAINT "quickwork_offers_task_id_quickwork_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."quickwork_tasks"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_offers" ADD CONSTRAINT "quickwork_offers_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_offers" ADD CONSTRAINT "quickwork_offers_talent_user_id_users_id_fk" FOREIGN KEY ("talent_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "quickwork_offers" ADD CONSTRAINT "quickwork_offers_booking_id_quickwork_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."quickwork_bookings"("id") ON DELETE set null ON UPDATE no action;
CREATE UNIQUE INDEX "quickwork_offers_one_each" ON "quickwork_offers" USING btree ("task_id","talent_user_id");
CREATE INDEX "quickwork_offers_talent_idx" ON "quickwork_offers" USING btree ("talent_user_id","updated_at");
CREATE INDEX "quickwork_offers_booking_idx" ON "quickwork_offers" USING btree ("booking_id");
CREATE POLICY "quickwork_offers_service_select" ON "quickwork_offers" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);
CREATE POLICY "quickwork_offers_service_insert" ON "quickwork_offers" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);
CREATE POLICY "quickwork_offers_service_update" ON "quickwork_offers" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);
REVOKE ALL ON public.quickwork_offers FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.quickwork_offers TO levav_app;
COMMIT;
