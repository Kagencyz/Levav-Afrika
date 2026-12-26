import type { ReactNode } from 'react';
import { t } from '@/copy';
import { LevavLogo } from '@/components/brand/LevavLogo';
import { CheckedSeal } from '@/components/brand/CheckedSeal';
import { PersonPhoto } from './PersonPhoto';

/** Slow, wide curves behind the card, like the ground of a printed certificate. */
const WAVES = Array.from({ length: 16 }, (_, i) => i);

/** A person's Levav ID. It shows only what it is given: nothing is scored or worked out here (PDR-0001). */
export function LevavIdCard({ name, headline, place, photoUrl, checked, status, readiness, children }: {
  name: string;
  headline?: string | null;
  place?: string | null;
  photoUrl?: string | null;
  checked: boolean;
  /** Said when the profile is not checked yet. */
  status?: ReactNode;
  readiness?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <article className="relative isolate flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-malachite text-paper shadow-[0_30px_60px_-32px_rgba(8,38,30,0.75)]">
      <svg aria-hidden="true" viewBox="0 0 400 260" preserveAspectRatio="xMaxYMid slice" className="absolute inset-0 -z-10 h-full w-full">
        <g fill="none" stroke="#F3C59E" strokeOpacity="0.13" strokeWidth="0.8">
          {WAVES.map((i) => <path key={i} d={`M${120 + i * 9} -20C${300 + i * 6} ${40 + i * 5} ${110 + i * 14} ${150 + i * 3} ${330 + i * 7} 290`} />)}
        </g>
      </svg>
      <div className="flex items-center justify-between gap-4 px-6 pt-6 sm:px-8 sm:pt-7">
        <LevavLogo decorative className="h-6 w-auto" />
        <p className="text-sm font-medium text-paper/85">{t('id.card.label')}</p>
      </div>
      <div className="flex flex-1 items-end gap-5 px-6 pb-6 pt-10 sm:px-8 sm:pt-14">
        <PersonPhoto name={name} photoUrl={photoUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="break-words font-display text-[1.75rem] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-4xl">{name}</p>
          {headline && <p className="mt-1.5 leading-snug text-paper/90">{headline}</p>}
          {place && <p className="mt-0.5 text-sm text-paper/80">{place}</p>}
        </div>
      </div>
      <div className="flex items-center gap-4 border-t border-paper/20 px-6 py-4 sm:px-8">
        {checked ? (
          <>
            <CheckedSeal size={56} />
            <p><span className="block font-display text-lg font-semibold leading-tight tracking-[-0.015em]">{t('id.card.checked')}</span><span className="mt-0.5 block text-sm leading-snug text-paper/80">{t('id.card.checked.help')}</span></p>
          </>
        ) : status}
      </div>
      {readiness && <div className="border-t border-paper/20 px-6 py-4 sm:px-8">{readiness}</div>}
      {children && <div className="border-t border-paper/20 px-6 py-2 sm:px-8">{children}</div>}
    </article>
  );
}
