-- Main letter: production deploy of migration 0029 (PDR-0056).
-- Adds one empty column to talents; changes no existing value.
-- Run only with owner approval, and BEFORE the server release that uses it.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'talents' AND column_name = 'main_letter') THEN
    RAISE EXCEPTION 'Levav: 0029 is already applied. Nothing to do.';
  END IF;
END
$$;
ALTER TABLE "talents" ADD COLUMN "main_letter" text;
ALTER TABLE "talents" ADD CONSTRAINT "talents_main_letter_length" CHECK ("talents"."main_letter" IS NULL OR char_length("talents"."main_letter") BETWEEN 1 AND 3000);
COMMIT;
