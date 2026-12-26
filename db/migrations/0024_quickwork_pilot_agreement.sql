-- PDR-0041: signatures, a down payment paid directly between the two people, and a contact number
-- for clients while SMS checks are not switched on. Additive: older bookings keep nulls.
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_phone" varchar(20);--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "agreement_version" varchar(40);--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_signed_name" varchar(120);--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "client_signed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "talent_signed_name" varchar(120);--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "talent_signed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_ngwee" integer;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD COLUMN "deposit_received_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quickwork_bookings" ADD CONSTRAINT "quickwork_bookings_deposit_range" CHECK ("quickwork_bookings"."deposit_ngwee" IS NULL OR "quickwork_bookings"."deposit_ngwee" BETWEEN 1 AND "quickwork_bookings"."price_ngwee");
