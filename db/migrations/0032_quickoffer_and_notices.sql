CREATE TYPE "public"."quickwork_notice_kind" AS ENUM('offer_received', 'offer_chosen', 'booking_requested', 'booking_accepted', 'booking_declined', 'booking_cancelled', 'deposit_sent', 'deposit_received', 'work_started', 'work_done', 'work_accepted', 'payment_confirmed', 'payment_settled', 'no_show', 'no_show_withdrawn');--> statement-breakpoint
CREATE TYPE "public"."quickwork_offer_status" AS ENUM('sent', 'withdrawn');--> statement-breakpoint
CREATE TABLE "quickwork_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"kind" "quickwork_notice_kind" NOT NULL,
	"task_id" uuid,
	"booking_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone,
	"emailed_at" timestamp with time zone,
	CONSTRAINT "quickwork_notices_about_something" CHECK ("quickwork_notices"."task_id" is not null or "quickwork_notices"."booking_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "quickwork_notices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quickwork_offers_price_min" CHECK ("quickwork_offers"."price_ngwee" >= 100000)
);
--> statement-breakpoint
ALTER TABLE "quickwork_offers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quickwork_notices" ADD CONSTRAINT "quickwork_notices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_notices" ADD CONSTRAINT "quickwork_notices_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_notices" ADD CONSTRAINT "quickwork_notices_task_id_quickwork_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."quickwork_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_notices" ADD CONSTRAINT "quickwork_notices_booking_id_quickwork_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."quickwork_bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_offers" ADD CONSTRAINT "quickwork_offers_task_id_quickwork_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."quickwork_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_offers" ADD CONSTRAINT "quickwork_offers_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_offers" ADD CONSTRAINT "quickwork_offers_talent_user_id_users_id_fk" FOREIGN KEY ("talent_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_offers" ADD CONSTRAINT "quickwork_offers_booking_id_quickwork_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."quickwork_bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quickwork_notices_user_idx" ON "quickwork_notices" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "quickwork_notices_emailed_idx" ON "quickwork_notices" USING btree ("emailed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "quickwork_offers_one_each" ON "quickwork_offers" USING btree ("task_id","talent_user_id");--> statement-breakpoint
CREATE INDEX "quickwork_offers_talent_idx" ON "quickwork_offers" USING btree ("talent_user_id","updated_at");--> statement-breakpoint
CREATE INDEX "quickwork_offers_booking_idx" ON "quickwork_offers" USING btree ("booking_id");--> statement-breakpoint
CREATE POLICY "quickwork_notices_service_select" ON "quickwork_notices" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "quickwork_notices_service_insert" ON "quickwork_notices" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "quickwork_notices_service_update" ON "quickwork_notices" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "quickwork_offers_service_select" ON "quickwork_offers" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "quickwork_offers_service_insert" ON "quickwork_offers" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "quickwork_offers_service_update" ON "quickwork_offers" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
REVOKE ALL ON public.quickwork_offers, public.quickwork_notices FROM public, anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.quickwork_offers, public.quickwork_notices TO levav_app;
