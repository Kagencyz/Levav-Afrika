-- The words for "other" work: production deploy of 0035_quickwork_other_work (PDR-0068).
-- Adds one empty column to two tables; changes no existing row. Run only with owner approval, BEFORE the server release.
-- The server before this one ignores the column, so that release can be put back at any time.
BEGIN;
ALTER TABLE "quickwork_availability" ADD COLUMN "category_detail" varchar(60);
ALTER TABLE "quickwork_tasks" ADD COLUMN "category_detail" varchar(60);
COMMIT;
