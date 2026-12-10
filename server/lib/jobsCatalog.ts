// Pure constants shared by the jobs router and the web app. No server-only
// imports may be added here — src/ imports this file through the @api alias.

export const JOB_CATEGORIES = [
  'accounting-finance',
  'administration',
  'agriculture',
  'construction-engineering',
  'customer-service',
  'education',
  'healthcare',
  'hospitality-tourism',
  'ict',
  'legal',
  'logistics-transport',
  'manufacturing',
  'marketing-communications',
  'mining-energy',
  'ngo-development',
  'sales',
  'security',
  'skilled-trades',
  'other',
] as const;
export type JobCategory = (typeof JOB_CATEGORIES)[number];

export const ZAMBIA_PROVINCES = [
  'Central',
  'Copperbelt',
  'Eastern',
  'Luapula',
  'Lusaka',
  'Muchinga',
  'Northern',
  'North-Western',
  'Southern',
  'Western',
] as const;

export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'contract', 'temporary', 'internship'] as const;
export const WORK_MODES = ['on_site', 'hybrid', 'remote'] as const;
export const SENIORITIES = ['entry', 'mid', 'senior', 'lead', 'executive'] as const;
export const SALARY_PERIODS = ['hour', 'day', 'month', 'year'] as const;
export const APPLICATION_STATUSES = [
  'submitted',
  'reviewing',
  'shortlisted',
  'interview',
  'offered',
  'hired',
  'not_selected',
  'withdrawn',
] as const;
export const EMPLOYER_SETTABLE_STATUSES = [
  'reviewing',
  'shortlisted',
  'interview',
  'offered',
  'hired',
  'not_selected',
] as const;
export const TRACKER_STAGES = ['saved', 'applied', 'interviewing', 'offer', 'closed'] as const;
export const MOMO_PROVIDERS = ['mtn_momo', 'airtel_money'] as const;
export const POSTED_WITHIN_DAYS = [1, 3, 7, 14, 30] as const;

/** Listings disappear after this many days unless closed earlier (PDR-0018 §5). */
export const LISTING_LIFETIME_DAYS = 45;
export const SEARCH_PAGE_SIZE = 20;
export const FEATURED_STRIP_SIZE = 3;

/** Hires an organisation makes free before it needs hire credit (PDR-0021). */
export const FREE_HIRES = 2;
