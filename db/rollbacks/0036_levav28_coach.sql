-- Reverses 0036_levav28_coach. Release a server without it first. Coach conversations are lost.
-- The AI feature name 'levav28_coach' stays: Postgres cannot drop one, and cost records may use it.
BEGIN;
DROP TABLE IF EXISTS public.levav28_coach_turns;
COMMIT;
