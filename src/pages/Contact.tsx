import { Link } from 'react-router';
import { ArrowRight, Mail } from 'lucide-react';
import { t } from '@/copy';
import { CONTACT_EMAIL } from '@/lib/contact';

/* Contact. The previous form only pretended to send (a timed toast, no
   request), and listed offices and a phone number Levav does not have. It
   now shows the real office (given by the owner, 27 Dec 2026), routes people to what works, and shows an email address only when the
   deployment configures a real one (VITE_CONTACT_EMAIL). */

const shell = 'mx-auto w-full max-w-[1100px] px-5 sm:px-8';

const ROUTES = [
  { title: 'contact.seekers.title', body: 'contact.seekers.body', to: '/my-jobs', action: 'jobs.nav.mine' },
  { title: 'contact.employers.title', body: 'contact.employers.body', to: '/employers', action: 'nav.hiring' },
] as const;

export default function Contact() {
  return (
    <div className={`${shell} pb-20 pt-14 sm:pt-20`}>
      <p className="label-mono text-copper-deep">{t('contact.eyebrow')}</p>
      <h1 className="mt-5 font-display text-[clamp(2.75rem,9vw,6rem)] font-semibold leading-[0.92] tracking-[-0.05em]">
        {t('contact.title')}
      </h1>

      {CONTACT_EMAIL && (
        <section aria-labelledby="contact-email" className="mt-12 border-t border-ink pt-5">
          <h2 id="contact-email" className="label-mono text-ink-muted">{t('contact.email.label')}</h2>
          <p className="mt-4 max-w-xl text-lg text-ink-muted">{t('contact.body')}</p>
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="btn-copper mt-6 inline-flex items-center gap-2 px-8 py-3 text-base"
          >
            <Mail size={18} aria-hidden="true" />
            {t('contact.email.action')}
          </a>
          <p className="mt-3 text-base">{CONTACT_EMAIL}</p>
        </section>
      )}

      <section aria-labelledby="contact-office" className="mt-12 border-t border-ink pt-5">
        <h2 id="contact-office" className="label-mono text-ink-muted">{t('contact.office.title')}</h2>
        <address className="mt-4 max-w-xl text-lg not-italic">{t('contact.office.address')}</address>
        <p className="mt-2 text-base text-ink-muted">{t('contact.office.owner')}</p>
      </section>

      <ul className="mt-12 grid gap-x-10 border-b border-rule md:grid-cols-2">
        {ROUTES.map((route) => (
          <li key={route.to} className="border-t border-ink py-6">
            <h2 className="font-display text-2xl font-medium tracking-[-0.03em] sm:text-3xl">{t(route.title)}</h2>
            <p className="mt-3 max-w-md text-base leading-relaxed text-ink-muted">{t(route.body)}</p>
            <Link
              to={route.to}
              className="mt-4 inline-flex min-h-11 items-center gap-2 font-medium text-copper-deep underline-offset-4 hover:underline"
            >
              {t(route.action)}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
