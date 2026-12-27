// PDR-0054: said in words and with a tick, never by colour alone. "Seen" is all it claims.
import { BadgeCheck } from 'lucide-react';
import { t } from '@/copy';

export function CertificateSeen() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#0E5A47]/40 px-2 py-0.5 text-xs font-medium text-[#0E5A47]" title={t('cert.seen.hint')}>
      <BadgeCheck size={13} aria-hidden="true" /> {t('cert.seen')}
    </span>
  );
}
