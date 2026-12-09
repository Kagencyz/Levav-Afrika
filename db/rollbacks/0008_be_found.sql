-- Rollback for 0008_be_found. Destroys profile rows, contact requests and hire credits; back up first.
DROP TABLE IF EXISTS public.admin_audit_log, public.hire_credit_purchases, public.contact_requests,
  public.talent_education, public.talent_experience;
ALTER TABLE public.talents
  DROP COLUMN IF EXISTS headline, DROP COLUMN IF EXISTS province, DROP COLUMN IF EXISTS town,
  DROP COLUMN IF EXISTS role_id, DROP COLUMN IF EXISTS seniority, DROP COLUMN IF EXISTS languages,
  DROP COLUMN IF EXISTS availability, DROP COLUMN IF EXISTS expected_pay_min, DROP COLUMN IF EXISTS cv_link,
  DROP COLUMN IF EXISTS phone, DROP COLUMN IF EXISTS open_to_employers, DROP COLUMN IF EXISTS vetting_status,
  DROP COLUMN IF EXISTS vetting_note, DROP COLUMN IF EXISTS submitted_at, DROP COLUMN IF EXISTS vetted_at,
  DROP COLUMN IF EXISTS vetted_by_user_id;
DROP INDEX IF EXISTS public.talents_discovery_idx;
DROP TYPE IF EXISTS public.contact_request_status, public.talent_availability, public.talent_vetting_status;
