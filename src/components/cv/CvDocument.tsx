// WP-0704, PDR-0070: the member's paper. The CV and the cover letter share one head and one look, on screen and,
// through PrintPortal, as the only thing on the page when the browser prints.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '@/copy';
import { sentences, studied } from '@/lib/letterWords';
import { letterBody } from '@/lib/letterBody';
import { CheckedSeal } from '@/components/brand/CheckedSeal';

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

/** Description text becomes bullets: one sentence or line, one achievement. */
export function bullets(text: string | null | undefined): string[] {
  return sentences(text ?? '')
    .map((line) => line.replace(/^\s*[-•*·]\s*/, '').trim())
    .filter(Boolean);
}

function years(start: number | null, end: number | null, current = false) {
  if (!start && !end) return '';
  if (current) return `${start ?? ''} – ${t('cv.present')}`;
  if (start && end && start !== end) return `${start} – ${end}`;
  return String(end ?? start);
}

/** Who the paper is from. The same head as server/lib/cv/pdf.ts draws, so what is seen is what is sent. */
type Sender = Pick<CvData, 'name' | 'headline' | 'location' | 'phone' | 'email' | 'checked'>;

function PaperHead({ from, as: Name = 'h1' }: { from: Sender; as?: 'h1' | 'p' }) {
  const contact = [from.location, from.phone, from.email].filter(Boolean);
  return (
    <header>
      <div className="h-[7px] bg-[linear-gradient(90deg,#7A3A12,#C8713A_30%,#F3C59E_46%,#B8632C_60%,#7A3A12)] [print-color-adjust:exact]" aria-hidden="true" />
      <div className="px-6 pt-7 sm:px-10 sm:pt-10 print:px-0 print:pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Name className="font-display text-[30px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[40px]">{from.name}</Name>
            {from.headline && <p className="mt-1.5 text-[14px] font-semibold text-[#8A4316]">{from.headline}</p>}
          </div>
          {from.checked && (
            <div className="flex shrink-0 flex-col-reverse items-end gap-1.5 text-right sm:flex-row sm:items-center sm:gap-2.5">
              <p className="text-[11px] leading-tight text-[#4B4740]"><span className="block text-[12px] font-semibold text-[#0E5A47]">{t('cv.levavId')}</span>{t('id.card.checked')}</p>
              <CheckedSeal size={48} />
            </div>
          )}
        </div>
        <div className="mt-4 border-t border-[#14120F] pt-2.5">
          {contact.length > 0 && (
            <p className="flex flex-wrap gap-x-5 gap-y-0.5 text-[12px]">
              <span className="sr-only">{t('cv.section.contact')}: </span>
              {contact.map((item) => <span key={item}>{item}</span>)}
            </p>
          )}
        </div>
      </div>
    </header>
  );
}

/** The section's name stands in a side column beside its content; on a phone it sits above it. */
function Section({ name, whole, children }: { name: string; whole?: boolean; children: ReactNode }) {
  return (
    <section className={`${whole ? 'cv-block ' : ''}mt-5 grid gap-x-6 gap-y-2 border-t border-[#D9D2C5] pt-4 sm:grid-cols-[128px_minmax(0,1fr)] print:grid-cols-[112px_minmax(0,1fr)]`}>
      <h2 className="font-display text-[14px] font-semibold leading-snug tracking-[-0.01em] text-[#8A4316]">{name}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Entry({ title, place, when, children }: { title: string; place: string; when: string; children?: ReactNode }) {
  return (
    <li className="cv-block">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[14px] font-semibold leading-snug">{title}</p>
        <p className="shrink-0 text-[12px] text-[#4B4740]">{when}</p>
      </div>
      <p className="text-[13px] text-[#4B4740]">{place}</p>
      {children}
    </li>
  );
}

const PAPER = 'cv-document bg-[#FFFFFF] pb-10 font-sans text-[13px] leading-relaxed text-[#14120F] [overflow-wrap:anywhere] print:pb-0';

export function CvDocument({ data, footer }: { data: CvData; footer?: ReactNode }) {
  return (
    <article className={PAPER} lang="en-ZM">
      <PaperHead from={data} />
      <div className="px-6 sm:px-10 print:px-0">
        {data.summary && <Section whole name={t('cv.section.summary')}><p className="whitespace-pre-line text-[14px]">{data.summary}</p></Section>}

        {data.experience.length > 0 && (
          <Section name={t('cv.section.experience')}>
            <ul className="space-y-4">
              {data.experience.map((job) => (
                <Entry key={job.id} title={job.title} place={job.organisationName} when={years(job.startYear, job.endYear, job.isCurrent)}>
                  {bullets(job.description).length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 marker:text-[#A8541F]">
                      {bullets(job.description).map((line, i) => <li key={i}>{line}</li>)}
                    </ul>
                  )}
                </Entry>
              ))}
            </ul>
          </Section>
        )}

        {data.education.length > 0 && (
          <Section name={t('cv.section.education')}>
            <ul className="space-y-3">
              {data.education.map((item) => (
                <Entry key={item.id} title={studied(item.qualification, item.fieldOfStudy)} place={item.institution} when={years(item.startYear, item.endYear)}>
                  {item.certificateSeenAt && <p className="text-[11px] text-[#0E5A47]">{t('cert.seen.cv')}</p>}
                </Entry>
              ))}
            </ul>
          </Section>
        )}

        {data.skills.length > 0 && (
          <Section whole name={t('cv.section.skills')}>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1">{data.skills.map((skill) => <li key={skill}>{skill}</li>)}</ul>
          </Section>
        )}
        {data.languages.length > 0 && <Section whole name={t('cv.section.languages')}><p>{data.languages.join(', ')}</p></Section>}
        <Section whole name={t('cv.section.references')}><p>{t('cv.references')}</p></Section>

        {data.checked && <p className="cv-block mt-6 text-[11px] leading-snug text-[#4B4740]">{t('id.card.checked.help')}</p>}
        {footer && <footer className="cv-block mt-6 border-t border-[#D9D2C5] pt-2 text-[11px] text-[#4B4740]">{footer}</footer>}
      </div>
    </article>
  );
}

/** The letter on the same paper as the CV, as server/lib/cv/pdf.ts draws it. */
export function LetterDocument({ from, text }: { from: Sender; text: string }) {
  const parts = letterBody(text, from);
  return (
    <article className={PAPER} lang="en-ZM">
      <PaperHead from={from} as="p" />
      <div className="space-y-3.5 px-6 pt-7 text-[14px] sm:px-10 print:px-0">
        {parts.map((part, i) => {
          const lines = part.split('\n');
          const signed = i === parts.length - 1 && lines.length > 1 && lines[lines.length - 1]!.trim() === from.name;
          return signed
            ? <div key={i}><p className="whitespace-pre-line">{lines.slice(0, -1).join('\n')}</p><p className="mt-2 font-display text-[19px] font-semibold tracking-[-0.02em]">{from.name}</p></div>
            : <p key={i} className="whitespace-pre-line">{part}</p>;
        })}
      </div>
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
