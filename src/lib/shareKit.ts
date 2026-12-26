// Ready-to-send job lists for WhatsApp groups, universities and social pages (PDR-0042).
// Built only from jobs open now. A person chooses where each one goes and sends it.
import { t } from '@/copy';
import { formatDate } from '@/components/jobs/jobUi';

export interface ShareJob {
  id: string;
  title: string;
  employerName: string;
  province: string | null;
  city: string | null;
  workMode: string;
  closesAt: Date | string | null;
}

export const SHARE_LIMIT = 10;
/** A group message is often read a day late, so a job about to close is left out. */
const MIN_LEFT_MS = 36 * 60 * 60 * 1000;

export const shareable = (jobs: ShareJob[], now = Date.now()): ShareJob[] =>
  jobs.filter((job) => !job.closesAt || new Date(job.closesAt).getTime() - now > MIN_LEFT_MS).slice(0, SHARE_LIMIT);

export function shareText(jobs: ShareJob[], audience: 'internships' | 'entry' | 'all', origin: string, link: string): string {
  const lines = jobs.map((job, index) => {
    const place = job.workMode === 'remote' ? t('jobs.workMode.remote') : (job.city ?? job.province);
    const facts = [job.employerName, place, job.closesAt ? t('jobs.card.closes', { date: formatDate(job.closesAt) }) : null].filter(Boolean).join(' · ');
    return `${index + 1}. ${job.title}\n${facts}\n${origin}/jobs/${job.id}`;
  });
  return [t(`share.head.${audience}`), ...lines, t('share.foot', { link: `${origin}${link}` })].join('\n\n');
}
