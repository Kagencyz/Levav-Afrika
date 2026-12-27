-- Reverses 0029. Every member's main letter is lost. Release a server without it first.
BEGIN;
ALTER TABLE public.talents DROP CONSTRAINT IF EXISTS talents_main_letter_length;
ALTER TABLE public.talents DROP COLUMN IF EXISTS main_letter;
COMMIT;
