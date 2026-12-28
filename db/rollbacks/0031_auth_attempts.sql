-- Reverses 0031. Release a server without it first. The unused browser rights stay removed: nothing needs them.
BEGIN;
DROP TABLE IF EXISTS public.auth_attempts;
COMMIT;
