-- Reverses 0033_job_full_details. Release a server without it first. Job text already written out stays;
-- the earlier words are in job_audit_log (action job.auto_details, detail.before). Those system rows would
-- break the old rule, so the rule comes back for new rows only.
BEGIN;
ALTER TABLE public.jobs DROP COLUMN IF EXISTS details_url_shown, DROP COLUMN IF EXISTS details_url, DROP COLUMN IF EXISTS details_attempts, DROP COLUMN IF EXISTS details_attempted_at, DROP COLUMN IF EXISTS details_read_at;
ALTER TABLE public.job_audit_log DROP CONSTRAINT IF EXISTS job_audit_actor_required;
ALTER TABLE public.job_audit_log ADD CONSTRAINT job_audit_actor_required CHECK (actor_user_id IS NOT NULL OR action IN ('job.auto_close')) NOT VALID;
COMMIT;
