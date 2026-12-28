import { useState } from 'react';
import { employerInitials, employerLogoUrl, logoFillsTile } from '@/lib/employerLogos';
import { cn } from '@/lib/utils';

/** The employer's logo beside their name. Initials show first and stay if no logo arrives. */
export function EmployerLogo({ name, className }: { name: string; className?: string }) {
  const url = employerLogoUrl(name);
  const [state, setState] = useState<'waiting' | 'shown' | 'none'>('waiting');
  return (
    <span aria-hidden="true" className={cn('relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-rule bg-white', className)}>
      {state !== 'shown' && <span className="font-display text-sm font-semibold text-malachite">{employerInitials(name)}</span>}
      {url && state !== 'none' && (
        <img
          src={url}
          alt=""
          width={128}
          height={128}
          loading="lazy"
          decoding="async"
          onLoad={() => setState('shown')}
          onError={() => setState('none')}
          className={cn('absolute inset-0 h-full w-full object-contain', state !== 'shown' && 'opacity-0', logoFillsTile(url) && '!p-0')}
        />
      )}
    </span>
  );
}
