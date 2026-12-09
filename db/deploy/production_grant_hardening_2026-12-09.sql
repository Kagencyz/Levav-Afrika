-- Applied to production (levav-talent-platform) on 2026-12-09 as Supabase
-- migration "harden_levav_app_grants", right after career_taxonomy (0006) and
-- jobs_mvp (0007).
--
-- Why: production had a default privilege (ALTER DEFAULT PRIVILEGES FOR ROLE
-- postgres ... GRANT arwd TO levav_app) that is not in this repository. It
-- silently gave levav_app DELETE on every new table, and UPDATE on the
-- append-only history tables. Repository policy is explicit grants only and no
-- DELETE anywhere (0002 section 5, AGENTS.md).
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.jobs, public.job_applications, public.job_tracker, public.job_boosts, public.job_application_events, public.job_audit_log FROM levav_app;
REVOKE UPDATE ON public.job_application_events, public.job_audit_log, public.taxonomy_audit_log FROM levav_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM levav_app;
