ALTER TABLE "quickwork_availability" ADD COLUMN "category_detail" varchar(60);--> statement-breakpoint
ALTER TABLE "quickwork_tasks" ADD COLUMN "category_detail" varchar(60);--> statement-breakpoint
ALTER TABLE "quickwork_availability" ADD CONSTRAINT "quickwork_availability_detail" CHECK ("quickwork_availability"."category_detail" IS NULL OR "quickwork_availability"."category" = 'other');--> statement-breakpoint
ALTER TABLE "quickwork_tasks" ADD CONSTRAINT "quickwork_tasks_detail" CHECK ("quickwork_tasks"."category_detail" IS NULL OR "quickwork_tasks"."category" = 'other');