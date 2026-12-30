CREATE TYPE "public"."quickwork_review_completion" AS ENUM('fully', 'mostly', 'partly', 'not_done');--> statement-breakpoint
CREATE TYPE "public"."quickwork_review_start" AS ENUM('on_time', 'little_late', 'late');--> statement-breakpoint
CREATE TYPE "public"."quickwork_review_status" AS ENUM('shown', 'removed');--> statement-breakpoint
CREATE TYPE "public"."work_sample_status" AS ENUM('pending', 'approved', 'rejected', 'removed');--> statement-breakpoint
ALTER TYPE "public"."quickwork_notice_kind" ADD VALUE IF NOT EXISTS 'review_received';--> statement-breakpoint
CREATE TABLE "quickwork_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"client_user_id" uuid NOT NULL,
	"talent_id" uuid NOT NULL,
	"started_on" "quickwork_review_start" NOT NULL,
	"completion" "quickwork_review_completion" NOT NULL,
	"quality" smallint NOT NULL,
	"communication" smallint NOT NULL,
	"initiative" smallint NOT NULL,
	"book_again" boolean NOT NULL,
	"comment" varchar(600),
	"status" "quickwork_review_status" DEFAULT 'shown' NOT NULL,
	"reply" varchar(400),
	"replied_at" timestamp with time zone,
	"report_note" varchar(400),
	"reported_at" timestamp with time zone,
	"decided_at" timestamp with time zone,
	"decided_by" uuid,
	"decision_note" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quickwork_reviews_points" CHECK ("quickwork_reviews"."quality" BETWEEN 1 AND 5 AND "quickwork_reviews"."communication" BETWEEN 1 AND 5 AND "quickwork_reviews"."initiative" BETWEEN 1 AND 5)
);
--> statement-breakpoint
ALTER TABLE "quickwork_reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "quickwork_work_samples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"talent_id" uuid NOT NULL,
	"title" varchar(80) NOT NULL,
	"about" varchar(300),
	"image" "bytea",
	"thumb" "bytea",
	"sha256" varchar(64) NOT NULL,
	"status" "work_sample_status" DEFAULT 'pending' NOT NULL,
	"review_note" varchar(200),
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quickwork_work_samples_size" CHECK ("quickwork_work_samples"."image" IS NULL OR octet_length("quickwork_work_samples"."image") <= 700000),
	CONSTRAINT "quickwork_work_samples_thumb_size" CHECK ("quickwork_work_samples"."thumb" IS NULL OR octet_length("quickwork_work_samples"."thumb") <= 80000),
	CONSTRAINT "quickwork_work_samples_pictures" CHECK ("quickwork_work_samples"."status" = 'removed' OR ("quickwork_work_samples"."image" IS NOT NULL AND "quickwork_work_samples"."thumb" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "quickwork_work_samples" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quickwork_reviews" ADD CONSTRAINT "quickwork_reviews_booking_id_quickwork_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."quickwork_bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_reviews" ADD CONSTRAINT "quickwork_reviews_client_user_id_users_id_fk" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_reviews" ADD CONSTRAINT "quickwork_reviews_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_reviews" ADD CONSTRAINT "quickwork_reviews_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_work_samples" ADD CONSTRAINT "quickwork_work_samples_talent_id_talents_id_fk" FOREIGN KEY ("talent_id") REFERENCES "public"."talents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quickwork_work_samples" ADD CONSTRAINT "quickwork_work_samples_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quickwork_reviews_one_each" ON "quickwork_reviews" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "quickwork_reviews_talent_idx" ON "quickwork_reviews" USING btree ("talent_id","created_at");--> statement-breakpoint
CREATE INDEX "quickwork_work_samples_talent_idx" ON "quickwork_work_samples" USING btree ("talent_id","created_at");--> statement-breakpoint
CREATE INDEX "quickwork_work_samples_status_idx" ON "quickwork_work_samples" USING btree ("status","created_at");--> statement-breakpoint
CREATE POLICY "quickwork_reviews_service_select" ON "quickwork_reviews" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "quickwork_reviews_service_insert" ON "quickwork_reviews" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "quickwork_reviews_service_update" ON "quickwork_reviews" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "quickwork_work_samples_service_select" ON "quickwork_work_samples" AS PERMISSIVE FOR SELECT TO "levav_app" USING (true);--> statement-breakpoint
CREATE POLICY "quickwork_work_samples_service_insert" ON "quickwork_work_samples" AS PERMISSIVE FOR INSERT TO "levav_app" WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "quickwork_work_samples_service_update" ON "quickwork_work_samples" AS PERMISSIVE FOR UPDATE TO "levav_app" USING (true) WITH CHECK (true);--> statement-breakpoint
REVOKE ALL ON public.quickwork_work_samples, public.quickwork_reviews FROM public, anon, authenticated, levav_app;--> statement-breakpoint
GRANT SELECT, INSERT ON public.quickwork_work_samples, public.quickwork_reviews TO levav_app;--> statement-breakpoint
GRANT UPDATE (image, thumb, status, review_note, reviewed_at, reviewed_by) ON public.quickwork_work_samples TO levav_app;--> statement-breakpoint
GRANT UPDATE (reply, replied_at, report_note, reported_at, status, decided_at, decided_by, decision_note) ON public.quickwork_reviews TO levav_app;
