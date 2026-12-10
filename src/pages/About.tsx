import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { t, type CopyKey } from '@/copy';

/* About Levav. States only what the product does today (PDR-0025). The
   previous page carried an invented leadership team, founding year and
   reach figures; they were removed. A founder's story and real team belong
   here once the owner supplies them (invariant 9). */

const shell = 'mx-auto w-full max-w-[1100px] px-5 sm:px-8';

const TODAY: { key: CopyKey; to: string }[] = [
  { key: 'about.today.jobs', to: '/opportunities' },
  { key: 'about.today.profiles', to: '/profile/create' },
  { key: 'about.today.cv', to: '/cv' },
  { key: 'about.today.wri', to: '/wri' },
];

const RULES: CopyKey[] = ['about.rules.fees', 'about.rules.data', 'about.rules.invent'];

export default function About() {
  return (
    <div className={`${shell} pb-20 pt-14 sm:pt-20`}>
      <p className="label-mono text-copper-deep">{t('about.eyebrow')}</p>
      <h1 className="mt-5 max-w-4xl font-display text-[clamp(2.5rem,9vw,6.5rem)] font-semibold leading-[0.98] tracking-[-0.04em] text-balance">
        {t('about.title')}
      </h1>
      <p className="mt-8 max-w-2xl text-lg leading-relaxed text-ink-muted sm:text-xl">{t('about.body')}</p>

      <section aria-labelledby="about-today" className="mt-16 border-t border-ink pt-5">
        <h2 id="about-today" className="label-mono text-ink-muted">{t('about.today.label')}</h2>
        <ul className="mt-6 border-b border-rule">
          {TODAY.map((item) => (
            <li key={item.key} className="border-t border-rule">
              <Link
                to={item.to}
                className="group flex min-h-16 items-center justify-between gap-6 py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
              >
                <span className="max-w-2xl text-lg leading-relaxed">{t(item.key)}</span>
                <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-copper-deep transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="about-rules" className="mt-16 border-t border-ink pt-5">
        <h2 id="about-rules" className="label-mono text-ink-muted">{t('about.rules.label')}</h2>
        <ol className="mt-6 grid gap-x-10 md:grid-cols-3">
          {RULES.map((rule, index) => (
            <li key={rule} className="border-t border-rule py-6">
              <p className="label-mono text-ink-muted">{String(index + 1).padStart(2, '0')}</p>
              <p className="mt-3 font-display text-2xl font-medium leading-snug tracking-[-0.03em]">{t(rule)}</p>
            </li>
          ))}
        </ol>
      </section>

      <Link to="/opportunities" className="btn-copper mt-14 inline-flex items-center gap-2 px-8 py-3 text-base">
        {t('about.cta')}
        <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </div>
  );
}
