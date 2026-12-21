// Capability register for the public capabilities page. Each status is set by hand
// from what is merged on main, not from marketing intent. A capability is "live" only
// when it is on main and working in production. Reviews and held PRs are never "live".
export type CapabilityStatus = 'live' | 'in_build' | 'not_connected' | 'coming_soon';

export type CapabilityTitleKey = 'capabilities.item.jobs.title' | 'capabilities.item.talent_search.title' | 'capabilities.item.company_verification.title' | 'capabilities.item.quickwork.title' | 'capabilities.item.mobile_money.title' | 'capabilities.item.card_payments.title' | 'capabilities.item.ai_cv_reader.title' | 'capabilities.item.ai_job_scout.title' | 'capabilities.item.employer_saved_searches.title' | 'capabilities.item.employer_fit.title' | 'capabilities.item.quickwork_reviews.title' | 'capabilities.item.level28.title' | 'capabilities.item.wri.title';
export type CapabilityBodyKey = 'capabilities.item.jobs.body' | 'capabilities.item.talent_search.body' | 'capabilities.item.company_verification.body' | 'capabilities.item.quickwork.body' | 'capabilities.item.mobile_money.body' | 'capabilities.item.card_payments.body' | 'capabilities.item.ai_cv_reader.body' | 'capabilities.item.ai_job_scout.body' | 'capabilities.item.employer_saved_searches.body' | 'capabilities.item.employer_fit.body' | 'capabilities.item.quickwork_reviews.body' | 'capabilities.item.level28.body' | 'capabilities.item.wri.body';

export interface Capability {
  id: string;
  status: CapabilityStatus;
  title: CapabilityTitleKey;
  body: CapabilityBodyKey;
}

export const CAPABILITIES: readonly Capability[] = [
  { id: 'jobs', status: 'live', title: 'capabilities.item.jobs.title', body: 'capabilities.item.jobs.body' },
  { id: 'talent_search', status: 'live', title: 'capabilities.item.talent_search.title', body: 'capabilities.item.talent_search.body' },
  { id: 'company_verification', status: 'live', title: 'capabilities.item.company_verification.title', body: 'capabilities.item.company_verification.body' },
  { id: 'quickwork', status: 'live', title: 'capabilities.item.quickwork.title', body: 'capabilities.item.quickwork.body' },
  { id: 'mobile_money', status: 'not_connected', title: 'capabilities.item.mobile_money.title', body: 'capabilities.item.mobile_money.body' },
  { id: 'card_payments', status: 'coming_soon', title: 'capabilities.item.card_payments.title', body: 'capabilities.item.card_payments.body' },
  { id: 'ai_cv_reader', status: 'not_connected', title: 'capabilities.item.ai_cv_reader.title', body: 'capabilities.item.ai_cv_reader.body' },
  { id: 'ai_job_scout', status: 'not_connected', title: 'capabilities.item.ai_job_scout.title', body: 'capabilities.item.ai_job_scout.body' },
  { id: 'employer_saved_searches', status: 'in_build', title: 'capabilities.item.employer_saved_searches.title', body: 'capabilities.item.employer_saved_searches.body' },
  { id: 'employer_fit', status: 'in_build', title: 'capabilities.item.employer_fit.title', body: 'capabilities.item.employer_fit.body' },
  { id: 'quickwork_reviews', status: 'in_build', title: 'capabilities.item.quickwork_reviews.title', body: 'capabilities.item.quickwork_reviews.body' },
  { id: 'level28', status: 'in_build', title: 'capabilities.item.level28.title', body: 'capabilities.item.level28.body' },
  { id: 'wri', status: 'in_build', title: 'capabilities.item.wri.title', body: 'capabilities.item.wri.body' },
];
