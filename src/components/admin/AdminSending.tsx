// PDR-0052: before members can send applications through Levav, an admin sends one to their own address.
import { Loader2, Mail } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { secondaryButton } from '@/components/jobs/jobUi';

export function AdminSending() {
  const status = trpc.applications.adminStatus.useQuery(undefined, { retry: false });
  const test = trpc.applications.adminTest.useMutation();
  if (status.isPending) return null;
  if (!status.data) return <p role="alert" className="mt-6 text-sm font-medium text-[#8A4316]">{t('send.admin.error')}</p>;
  const { ready, open } = status.data;
  return (
    <section aria-labelledby="admin-sending" className="mt-6 rounded-2xl border border-rule bg-white p-5">
      <h3 id="admin-sending" className="font-display text-lg font-semibold text-ink">{t('send.admin.title')}</h3>
      <p className="mt-1 text-sm text-ink/80">{t(open ? 'send.admin.open' : ready ? 'send.admin.ready' : 'send.admin.noKey')}</p>
      {ready && (
        <button type="button" className={`${secondaryButton} mt-4`} aria-disabled={test.isPending} onClick={() => !test.isPending && test.mutate()}>
          {test.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Mail size={16} aria-hidden="true" />} {t('send.admin.test')}
        </button>
      )}
      <p role="status" className="mt-2 text-sm font-medium text-[#0E5A47] [overflow-wrap:anywhere]">{test.data ? t('send.admin.sent', { email: test.data.to }) : ''}</p>
      {test.error && <p role="alert" className="text-sm font-medium text-[#8A4316]">{t(test.error.message === 'PROFILE_REQUIRED' ? 'send.admin.noProfile' : test.error.message === 'SEND_NO_ANSWER' ? 'send.admin.unsure' : 'send.admin.failed')}</p>}
    </section>
  );
}
