-- Rollback for 0025_match_alerts. Deploy the previous release first. Drops only the record of which
-- matches each member has seen; it is worked out again if the feature returns. The ai_feature value stays.
BEGIN;
DROP TABLE IF EXISTS public.match_alerts;
COMMIT;
