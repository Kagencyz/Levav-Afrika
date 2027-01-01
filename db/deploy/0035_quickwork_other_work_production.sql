-- The words for "other" work: production deploy of 0035_quickwork_other_work (PDR-0068).
-- Adds one empty column to two tables; changes no existing row. Run only with owner approval, BEFORE the server release.
BEGIN;
ALTER TABLE "quickwork_availability" ADD COLUMN "category_detail" varchar(60);
ALTER TABLE "quickwork_tasks" ADD COLUMN "category_detail" varchar(60);
ALTER TABLE "quickwork_availability" ADD CONSTRAINT "quickwork_availability_detail" CHECK ("quickwork_availability"."category_detail" IS NULL OR "quickwork_availability"."category" = 'other');
ALTER TABLE "quickwork_tasks" ADD CONSTRAINT "quickwork_tasks_detail" CHECK ("quickwork_tasks"."category_detail" IS NULL OR "quickwork_tasks"."category" = 'other');
COMMIT;
