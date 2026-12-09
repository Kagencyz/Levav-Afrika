-- Rollback for 0007_jobs_mvp. Destroys all jobs data; take a backup first.
DROP TABLE IF EXISTS public.job_audit_log, public.job_boosts, public.job_tracker,
  public.job_application_events, public.job_applications, public.jobs;
DROP TYPE IF EXISTS public.momo_provider, public.job_boost_status, public.job_tracker_stage,
  public.application_status, public.apply_method, public.salary_period, public.work_mode,
  public.employment_type, public.job_status, public.job_source;
