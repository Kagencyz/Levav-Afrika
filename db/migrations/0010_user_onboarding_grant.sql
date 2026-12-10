-- PDR-0025. user_onboarding (0003) was never granted to levav_app in this
-- repository. Production has the grant only because of a default privilege
-- that was revoked on 2026-12-09 (db/deploy/production_grant_hardening_2026-12-09.sql),
-- so a database built from these migrations could not run onboarding.save or
-- dashboard.summary. Explicit grant, matching production exactly; no DELETE
-- (0002 section 5). Idempotent: a no-op where the grant already exists.
GRANT SELECT, INSERT, UPDATE ON public.user_onboarding TO levav_app;
