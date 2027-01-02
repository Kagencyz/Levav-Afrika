/**
 * Every page is its own file, fetched when it is needed (PDR-0066). Opening a job must not cost someone the
 * admin desk and the CV builder in mobile data.
 */
import { matchPath } from 'react-router';
import { page } from '@/lib/lazyPage';

/** These pages start hidden and are brought in by the animation engine, so they wait for it. */
const withMotion = <T,>(file: Promise<T>): Promise<T> => Promise.all([file, import('@/lib/motionEngine')]).then(([loaded]) => loaded);

export const Home = page(() => import('./Home'));
export const TalentDirectory = page(() => import('./TalentDirectory'));
export const TalentProfile = page(() => import('./TalentProfile'));
export const TalentRequests = page(() => import('./TalentRequests'));
export const CvBuilder = page(() => import('./CvBuilder'));
export const CoverLetter = page(() => import('./CoverLetter'));
export const EmployerCv = page(() => import('./EmployerCv'));
export const Readiness = page(() => import('./Readiness'));
export const Employers = page(() => import('./Employers'));
export const Opportunities = page(() => import('./Opportunities'));
export const JobDetail = page(() => import('./JobDetail'));
export const About = page(() => import('./About'));
export const Privacy = page(() => import('./Privacy'));
export const Terms = page(() => import('./Terms'));
export const HowWeUseAi = page(() => import('./HowWeUseAi'));
export const Contact = page(() => import('./Contact'));
export const Auth = page(() => withMotion(import('./Auth')));
export const Dashboard = page(() => import('./Dashboard'));
export const Welcome = page(() => withMotion(import('./Welcome')));
export const ProfileCreate = page(() => import('./ProfileCreate'));
export const JobApply = page(() => import('./JobApply'));
export const EmployerJobs = page(() => import('./EmployerJobs'));
export const MyJobs = page(() => import('./MyJobs'));
export const Matches = page(() => import('./Matches'));
export const JobAlerts = page(() => import('./JobAlerts'));
export const JobAlertManage = page(() => import('./JobAlertManage'));
export const Notifications = page(() => import('./Notifications'));
export const ApplyToMatches = page(() => import('./ApplyToMatches'));
export const Pledge = page(() => import('./Pledge'));
export const QuickWork = page(() => import('./QuickWork'));
export const PracticeWeek = page(() => import('./PracticeWeek'));
export const AdminJobs = page(() => import('./AdminJobs'));
export const NotFound = page(() => withMotion(import('./NotFound')));

const ROUTES = [
  ['/', Home],
  ['/talent', TalentDirectory],
  ['/talent/requests', TalentRequests],
  ['/talent/:id', TalentProfile],
  ['/talent/:id/cv', EmployerCv],
  ['/cv', CvBuilder],
  ['/cv/cover-letter', CoverLetter],
  ['/wri', Readiness],
  ['/employers', Employers],
  ['/opportunities', Opportunities],
  ['/jobs/:id', JobDetail],
  ['/job-alerts', JobAlerts],
  ['/job-alerts/manage', JobAlertManage],
  ['/about', About],
  ['/how-we-use-ai', HowWeUseAi],
  ['/contact', Contact],
  ['/privacy', Privacy],
  ['/terms', Terms],
  ['/welcome', Welcome],
  ['/profile/create', ProfileCreate],
  ['/apply/:jobId', JobApply],
  ['/dashboard', Dashboard],
  ['/quickwork', QuickWork],
  ['/levav28', PracticeWeek],
  ['/pledge', Pledge],
  ['/matches', Matches],
  ['/notifications', Notifications],
  ['/matches/apply', ApplyToMatches],
  ['/my-jobs', MyJobs],
  ['/admin/jobs', AdminJobs],
  ['/employer/jobs', EmployerJobs],
  ['/auth', Auth],
] as const;

/** Fetches a page's file ahead of time. Does nothing for an address Levav does not have. */
export function preloadPath(pathname: string): Promise<unknown> {
  const route = ROUTES.find(([path]) => matchPath(path, pathname));
  return route ? route[1].preload() : Promise.resolve();
}
