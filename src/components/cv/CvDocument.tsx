// WP-0704: one CV document, two templates. Rendered on screen as a preview and,
// through PrintPortal, as the only thing on the page when the browser prints.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '@/copy';
import { CheckedSeal } from '@/components/brand/CheckedSeal';

export type CvTemplate = 'classic' | 'levav';

export interface CvExperience {
  id: string;
  title: string;
  organisationName: string;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  description: string | null;
}

export interface CvEducation {
  id: string;
  institution: string;
  qualification: string;
  fieldOfStudy: string | null;
  startYear: number | null;
  endYear: number | null;
  /** When an admin saw the certificate for this entry (PDR-0054). */
  certificateSeenAt?: string | null;
}

export interface CvData {
  name: string;
  headline?: string | null;
  location?: string | null;
  phone?: string | null;
  email?: string | null;
  summary?: string | null;
  skills: string[];
  languages: string[];
  experience: CvExperience[];
  education: CvEducation[];
  /** Levav has checked the profile: the CV carries the Levav ID line and seal (PDR-0052). */
  checked?: boolean;
}

/** Description text becomes bullets: one line, one achievement. */
export function bullets(text: string | null | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .map((line) => line.replace(/^\s*[-•*·]\s*/, '').trim())
    .filter(Boolean);
}

function years(start: number | null, end: number | null, current = false) {
  if (!start && !end) return '';
  if (current) return `${start ?? ''} – ${t('cv.present')}`;
  if (start && end && start !== end) return `${start} – ${end}`;
  return String(end ?? start);
}

const tone = {
  classic: {
    root: 'font-sans text-[#14120F]',
    name: 'text-[26px] font-semibold leading-tight tracking-tight',
    headline: 'mt-1 text-[14px] text-[#14120F]/80',
    contact: 'mt-2 text-[12px] text-[#14120F]/75',
    section: 'mt-6 border-b border-[#14120F]/25 pb-1 text-[13px] font-semibold',
    rule: '',
  },
  levav: {
    root: 'font-sans text-[#14120F]',
    name: 'font-display text-[32px] leading-none tracking-tight',
    headline: 'mt-2 text-[14px] font-medium text-[#8A4316]',
    contact: 'mt-3 text-[12px] text-[#14120F]/75',
    section: 'mt-7 text-[13px] font-semibold text-[#8A4316]',
    rule: 'mt-5 h-px bg-[#A8541F]',
  },
} as const;

export function CvDocument({ data, template, footer }: { data: CvData; template: CvTemplate; footer?: ReactNode }) {
  const s = tone[template];
  const contact = [data.location, data.phone, data.email].filter(Boolean);
  return (
    <article className={`cv-document [overflow-wrap:anywhere] ${s.root} bg-[#FFFFFF] text-[13px] leading-relaxed`} lang="en-ZM">
      <header>
        <h1 className={s.name}>{data.name}</h1>
        {data.headline && <p className={s.headline}>{data.headline}</p>}
        {contact.length > 0 && (
          <p className={s.contact}>
            <span className="sr-only">{t('cv.section.contact')}: </span>
            {contact.join('  ·  ')}
          </p>
        )}
        {data.checked && (
          <div className="mt-3 flex items-center gap-2.5">
            <CheckedSeal size={34} />
            <div>
              <p className="text-[12px] font-semibold text-[#0E5A47]">{t('cv.levavId')} · {t('id.card.checked')}</p>
              <p className="text-[10px] leading-snug text-[#14120F]/75">{t('id.card.checked.help')}</p>
            </div>
          </div>
        )}
        {s.rule && <div className={s.rule} aria-hidden="true" />}
      </header>

      {data.summary && (
        <section className="cv-block">
          <h2 className={s.section}>{t('cv.section.summary')}</h2>
          <p className="mt-2 whitespace-pre-line">{data.summary}</p>
        </section>
      )}

      {data.experience.length > 0 && (
        <section>
          <h2 className={s.section}>{t('cv.section.experience')}</h2>
          <ul className="mt-2 space-y-4">
            {data.experience.map((job) => (
              <li key={job.id} className="cv-block">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="font-semibold">{job.title} <span className="font-normal">· {job.organisationName}</span></p>
                  <p className="text-[12px] text-[#14120F]/75">{years(job.startYear, job.endYear, job.isCurrent)}</p>
                </div>
                {bullets(job.description).length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {bullets(job.description).map((line, i) => <li key={i}>{line}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.education.length > 0 && (
        <section>
          <h2 className={s.section}>{t('cv.section.education')}</h2>
          <ul className="mt-2 space-y-3">
            {data.education.map((item) => (
              <li key={item.id} className="cv-block flex flex-wrap items-baseline justify-between gap-x-4">
                <p>
                  <span className="font-semibold">{item.qualification}{item.fieldOfStudy ? `, ${item.fieldOfStudy}` : ''}</span>
                  {' · '}{item.institution}
                  {item.certificateSeenAt && <span className="block text-[11px] text-[#0E5A47]">{t('cert.seen.cv')}</span>}
                </p>
                <p className="text-[12px] text-[#14120F]/75">{years(item.startYear, item.endYear)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.skills.length > 0 && (
        <section className="cv-block">
          <h2 className={s.section}>{t('cv.section.skills')}</h2>
          {template === 'levav' ? (
            <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-0.5">
              {data.skills.map((skill) => <li key={skill}>{skill}</li>)}
            </ul>
          ) : (
            <p className="mt-2">{data.skills.join(', ')}</p>
          )}
        </section>
      )}

      {data.languages.length > 0 && (
        <section className="cv-block">
          <h2 className={s.section}>{t('cv.section.languages')}</h2>
          <p className="mt-2">{data.languages.join(', ')}</p>
        </section>
      )}

      <p className="cv-block mt-6 text-[12px] text-[#14120F]/75">{t('cv.references')}</p>
      {footer && <footer className="cv-block mt-6 border-t border-[#14120F]/20 pt-2 text-[10px] text-[#14120F]/70">{footer}</footer>}
    </article>
  );
}

/**
 * Renders its children as a direct child of <body>. The print stylesheet shows
 * only this element when the page prints, so Save as PDF gives a clean A4
 * document with no app chrome and no blank trailing pages.
 */
export function PrintPortal({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const el = document.createElement('div');
    el.className = 'print-portal';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    setHost(el);
    return () => {
      el.remove();
    };
  }, []);
  return host ? createPortal(children, host) : null;
}

/** Sets the document title (which browsers use as the PDF file name) while printing. */
export function printAs(fileTitle: string) {
  const previous = document.title;
  document.title = fileTitle;
  const restore = () => {
    document.title = previous;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  window.print();
}
