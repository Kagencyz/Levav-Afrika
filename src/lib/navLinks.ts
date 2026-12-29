import type { CopyKey } from '@/copy';

/**
 * Grouped by audience. Every destination is a working page (PDR-0025): the
 * prototype surfaces (Feed, Learn, Impact) are not linked
 * until they are built, and the notification bell, which only ever showed
 * sample notifications, was removed rather than presented as working.
 */
export const talentLinks: { label: CopyKey; path: string }[] = [
  { label: 'nav.findJobs', path: '/opportunities' },
  { label: 'nav.quickwork', path: '/quickwork' },
  { label: 'nav.beFound', path: '/profile/create' },
  { label: 'nav.cvBuilder', path: '/cv' },
  { label: 'practice.nav', path: '/levav28' },
  { label: 'wri.entry', path: '/wri' },
];

export const employerLinks: { label: CopyKey; path: string }[] = [
  { label: 'nav.hiring', path: '/employers' },
  { label: 'landing.cta.employer', path: '/employer/jobs' },
  { label: 'nav.browseTalent', path: '/talent' },
];

export function isGroupActive(pathname: string, links: { path: string }[]) {
  return links.some((l) => pathname === l.path || pathname.startsWith(`${l.path}/`));
}
