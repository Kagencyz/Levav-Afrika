// PDR-0049: the one place that says what Levav uses AI for and what is sent (PDR-0051: companies are named on request).
import { Link } from 'react-router';
import { t, type CopyKey } from '@/copy';
import { trpc } from '@/providers/trpc';
import { PageShell, primaryButton } from '@/components/jobs/jobUi';

const SECTIONS = ['week', 'coach', 'letter', 'cv', 'improve', 'match', 'brief', 'jobs', 'removed', 'who'] as const;

export default function HowWeUseAi() {
  // Described only to people who can use it.
  const brief = trpc.talent.briefStatus.useQuery(undefined, { retry: false, staleTime: 60_000 });
  const match = trpc.jobs.aiMatchOpen.useQuery(undefined, { retry: false, staleTime: 60_000 });
  const coach = trpc.levav28.coachOpen.useQuery(undefined, { retry: false, staleTime: 60_000 });
  return (
    <PageShell narrow>
      <h1 className="font-display text-4xl font-semibold leading-[1.02] tracking-[-0.035em] text-ink sm:text-5xl">{t('ai.title')}</h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink/85">{t('ai.intro')}</p>
      <div className="mt-10 max-w-xl divide-y divide-rule border-y border-rule">
        {SECTIONS.filter((key) => (key !== 'coach' || coach.data === true) && (key !== 'match' || match.data === true) && (key !== 'brief' || brief.data?.open === true)).map((key) => (
          <section key={key} className="py-6">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">{t(`ai.${key}.title` as CopyKey)}</h2>
            <p className="mt-2 leading-relaxed text-ink/85">{t(`ai.${key}.body` as CopyKey)}</p>
          </section>
        ))}
      </div>
      <h2 className="mt-8 font-display text-2xl font-semibold tracking-[-0.025em] text-ink">{t('ai.ask.title')}</h2>
      <p className="mt-2 max-w-xl leading-relaxed text-ink/85">{t('ai.ask.body')}</p>
      <Link to="/contact" className={`${primaryButton} mt-5`}>{t('nav.contact')}</Link>
    </PageShell>
  );
}
