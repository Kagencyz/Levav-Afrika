// PDR-0073: the privacy and terms pages share one plain layout.
import { Link } from 'react-router';
import type { ReactNode } from 'react';
import { t, type CopyKey } from '@/copy';
import { PageShell } from '@/components/jobs/jobUi';

const linkClass = 'inline-flex min-h-6 items-center font-medium text-copper-deep underline underline-offset-4';

/** Opens beside a form, so nothing typed is lost. */
export function LegalLink({ to, children }: { to: '/privacy' | '/terms'; children: ReactNode }) {
  return <Link to={to} target="_blank" className={linkClass}>{children}</Link>;
}

export function LegalPage({ page, sections }: { page: 'privacy' | 'terms'; sections: readonly string[] }) {
  return (
    <PageShell narrow>
      <h1 className="font-display text-4xl font-semibold leading-[1.02] tracking-[-0.035em] text-ink sm:text-5xl">{t(`${page}.title`)}</h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink/85">{t(`${page}.intro`)}</p>
      <p className="mt-3 text-sm text-ink-muted">{t('legal.updated')}</p>
      <div className="mt-10 max-w-xl divide-y divide-rule border-y border-rule">
        {sections.map((key) => (
          <section key={key} id={key} className="scroll-mt-24 py-6">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">{t(`${page}.${key}.title` as CopyKey)}</h2>
            <p className="mt-2 leading-relaxed text-ink/85">{t(`${page}.${key}.body` as CopyKey)}</p>
            {key === 'ai' && <Link to="/how-we-use-ai" className={`${linkClass} mt-2`}>{t('ai.link')}</Link>}
          </section>
        ))}
      </div>
      <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
        <Link to="/contact" className={linkClass}>{t('nav.contact')}</Link>
        <Link to={page === 'privacy' ? '/terms' : '/privacy'} className={linkClass}>{t(page === 'privacy' ? 'legal.terms' : 'legal.privacy')}</Link>
      </p>
    </PageShell>
  );
}
