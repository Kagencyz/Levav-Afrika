import { Link } from 'react-router';
import { LevavLogo } from '@/components/brand/LevavLogo';
import { t } from '@/copy';

// Copper & Malachite footer (PDR-0019). The previous newsletter form saved
// nothing and the social icons linked nowhere; both were removed rather than
// presented as working (PDR-0009). Every link here goes to a working page (PDR-0025).

const columns = [
  {
    heading: () => t('landing.footer.jobs'),
    links: [
      { label: () => t('landing.cta.seeker'), to: '/opportunities' },
      { label: () => t('jobAlerts.nav'), to: '/job-alerts' },
      { label: () => t('jobs.nav.mine'), to: '/my-jobs' },
      { label: () => t('nav.quickwork'), to: '/quickwork' },
      { label: () => t('landing.cta.employer'), to: '/employer/jobs' },
    ],
  },
  {
    heading: () => t('landing.footer.you'),
    links: [
      { label: () => t('nav.beFound'), to: '/profile/create' },
      { label: () => t('nav.cvBuilder'), to: '/cv' },
      { label: () => t('practice.nav'), to: '/levav28' },
      { label: () => t('wri.entry'), to: '/wri' },
      { label: () => t('nav.requests'), to: '/profile/create#requests' },
    ],
  },
  {
    heading: () => t('landing.footer.company'),
    links: [
      { label: () => t('nav.about'), to: '/about' },
      { label: () => t('pledge.nav'), to: '/pledge' },
      { label: () => t('ai.link'), to: '/how-we-use-ai' },
      { label: () => t('legal.privacy'), to: '/privacy' },
      { label: () => t('legal.terms'), to: '/terms' },
      { label: () => t('nav.contact'), to: '/contact' },
      { label: () => t('nav.hiring'), to: '/employers' },
      { label: () => t('nav.browseTalent'), to: '/talent' },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="relative z-10 bg-ink text-paper">
      <div className="mx-auto w-full max-w-[1400px] px-5 pb-10 pt-16 sm:px-8">
        <div className="grid gap-12 border-t border-paper/80 pt-8 md:grid-cols-12">
          <p className="font-display text-2xl font-medium tracking-[-0.03em] md:col-span-4">{t('global.tagline')}</p>
          {columns.map((column) => (
            <nav key={column.heading()} aria-label={column.heading()} className="md:col-span-2 md:col-start-auto">
              <p className="label-mono text-paper/65">{column.heading()}</p>
              <ul className="mt-4 space-y-1">
                {column.links.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="inline-flex min-h-10 items-center text-base text-paper/80 transition-colors hover:text-copper-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper-light"
                    >
                      {link.label()}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        {/* Same mark and size as the header logo, so the brand reads as one system. */}
        <div className="mt-14 flex flex-wrap items-center justify-between gap-6 border-t border-paper/15 pt-8 sm:mt-16">
          <Link
            to="/"
            aria-label={t('nav.home.label')}
            className="inline-flex rounded-md text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper-light"
          >
            <LevavLogo variant="compact" decorative className="h-7 w-auto sm:h-8" />
          </Link>
          <div className="max-w-md text-sm text-paper/65">
            <p>{t('landing.footer.rights', { year: new Date().getFullYear() })}</p>
            <address className="mt-1 not-italic">{t('contact.office.address')}</address>
          </div>
        </div>
      </div>
    </footer>
  );
}
