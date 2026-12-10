/**
 * Signup goals, personal statuses, and first-experience routing
 * (upgrade brief §3). The slugs must stay in sync with
 * server/routes/onboarding.ts — enforced by onboardingRouting.test.ts.
 */
import { t } from '@/copy';

export const SIGNUP_GOALS = [
  { slug: 'develop', label: t('intent.develop') },
  { slug: 'find-job', label: t('intent.find_work') },
  { slug: 'find-quickwork', label: t('intent.find_quickwork') },
  { slug: 'hire', label: t('intent.hire') },
  { slug: 'post-quickwork', label: t('intent.post_quickwork') },
  { slug: 'find-volunteer', label: t('intent.contribute') },
  { slug: 'post-volunteer', label: t('intent.post_contribution') },
  { slug: 'learn', label: t('intent.learn') },
  { slug: 'community', label: t('intent.network') },
] as const;

export type GoalSlug = (typeof SIGNUP_GOALS)[number]['slug'];

/**
 * Goals offered at sign-up today (PDR-0025). QuickWork, contribution,
 * learning and the community feed are not built, so they are not offered; their slugs stay valid so
 * goals saved earlier still load.
 */
const LIVE_GOALS: readonly GoalSlug[] = ['find-job', 'develop', 'hire'];
export const OFFERED_GOALS = LIVE_GOALS.map((slug) => SIGNUP_GOALS.find((goal) => goal.slug === slug)!);

export const PERSONAL_STATUSES = [
  { slug: 'employed', label: t('situation.employed') },
  { slug: 'unemployed', label: t('situation.not_working') },
  { slug: 'self_employed', label: t('situation.self_employed') },
  { slug: 'freelancing', label: t('situation.freelancing') },
  { slug: 'studying', label: t('situation.studying') },
  { slug: 'volunteering', label: t('situation.legacy.volunteering') },
  { slug: 'changing_careers', label: t('situation.legacy.changing_careers') },
  { slug: 'returning_to_work', label: t('situation.career_break') },
  { slug: 'running_organization', label: t('situation.running_organisation') },
] as const;

export type StatusSlug = (typeof PERSONAL_STATUSES)[number]['slug'];

/**
 * First destination per primary goal (brief §3.3). Every destination is a
 * working page (PDR-0025). Goals whose own workspace is not built yet go to
 * the closest working page; the goal itself is still recorded on the account.
 */
const GOAL_DESTINATIONS: Record<GoalSlug, string> = {
  develop: '/wri',
  'find-job': '/opportunities',
  'find-quickwork': '/opportunities',
  hire: '/employers',
  'post-quickwork': '/employer/jobs',
  'find-volunteer': '/dashboard',
  'post-volunteer': '/dashboard',
  learn: '/dashboard',
  community: '/dashboard',
};

export function isGoalSlug(value: string | null | undefined): value is GoalSlug {
  return !!value && SIGNUP_GOALS.some((g) => g.slug === value);
}

/** The first selected goal is the primary path (brief §3.1). */
export function derivePrimaryGoal(goals: GoalSlug[]): GoalSlug | null {
  return goals.length > 0 ? goals[0] : null;
}

/** Route for the user's first experience after preference selection. */
export function destinationForGoals(goals: GoalSlug[]): string {
  const primary = derivePrimaryGoal(goals);
  if (!primary) return '/dashboard';
  return GOAL_DESTINATIONS[primary];
}
