-- Reverses 0035_quickwork_other_work. Release a server without it first. The typed words are lost; the type stays "other".
BEGIN;
ALTER TABLE public.quickwork_availability DROP COLUMN IF EXISTS category_detail;
ALTER TABLE public.quickwork_tasks DROP COLUMN IF EXISTS category_detail;
COMMIT;
