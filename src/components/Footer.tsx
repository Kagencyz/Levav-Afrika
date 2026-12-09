import { Link } from 'react-router';
import { LevavLogo } from '@/components/brand/LevavLogo';
import { t } from '@/copy';

// Copper & Malachite footer (PDR-0019). The previous newsletter form saved
// nothing and the social icons linked nowhere; both were removed rather than
// presented as working (PDR-0009).

const columns = [
  {
    heading: () => t('landing.footer.jobs'),
    links: [
      { label: () => t('landing.cta.seeker'), to: '/opportunities' },
      { label: () => t('jobs.nav.mine'), to: '/my-jobs' },
      { label: () => t('landing.cta.employer'), to: '/employer/jobs' },
    ],
  },
  {
    heading: () => t('landing.footer.ecosystem'),
    links: [
      { label: () => 'Levav 28', to: '/levav28' },
      { label: () => 'QuickWork', to: '/quickwork' },
      { label: () => 'Levav Impact', to: '/impact' },
      { label: () => 'Talent', to: '/talent' },
    ],
  },
  {
    heading: () => t('landing.footer.company'),
    links: [
      { label: () => 'About', to: '/about' },
      { label: () => 'Contact', to: '/contact' },
      { label: () => 'Employers', to: '/employers' },
      { label: () => 'Champions', to: '/champion-apply' },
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

        <LevavLogo variant="lockup" metallic shine className="mt-14 h-auto w-[78%] max-w-[860px] sm:mt-16 sm:w-[72%]" />
        <p className="label-mono mt-8 text-paper/65">{t('landing.footer.rights', { year: new Date().getFullYear() })}</p>
      </div>
    </footer>
  );
}
