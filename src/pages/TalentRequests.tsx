// WP-0701: a verified employer's contact requests and the details people chose to share.
import { Link } from 'react-router';
import { ArrowLeft, Loader2, Mail, Phone } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { PageShell, StateMessage, errorMessage, formatDate, label, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

export default function TalentRequests() {
  const { isAuthenticated, isLoading } = useAuth();
  const utils = trpc.useUtils();
  const sent = trpc.talent.sentContactRequests.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const withdraw = trpc.talent.withdrawContactRequest.useMutation({ onSuccess: () => utils.talent.sentContactRequests.invalidate() });

  return (
    <PageShell narrow>
      <Link to="/talent" className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-ink/65 hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" /> {t('talent.view.back')}
      </Link>
      <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('talent.sent.title')}</h1>

      <div className="mt-8">
        {isLoading || (isAuthenticated && sent.isLoading) ? (
          <div className="flex justify-center py-20" role="status">
            <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
            <span className="sr-only">{t('global.state.loading')}</span>
          </div>
        ) : !isAuthenticated || sent.error?.data?.code === 'FORBIDDEN' ? (
          <StateMessage
            title={t('talent.gate.signin.title')}
            body={t('talent.gate.noorg.body')}
            action={<Link to={isAuthenticated ? '/employers' : '/auth'} className={primaryButton}>{isAuthenticated ? t('talent.gate.noorg.action') : t('talent.gate.signin.action')}</Link>}
          />
        ) : sent.isError ? (
          <StateMessage title={errorMessage(sent.error)} />
        ) : sent.data?.length === 0 ? (
          <StateMessage title={t('talent.sent.empty')} action={<Link to="/talent" className={primaryButton}>{t('talent.search.title')}</Link>} />
        ) : (
          <ul className="grid gap-3">
            {withdraw.isError && <li role="alert" className="text-sm text-red-800">{errorMessage(withdraw.error)}</li>}
            {sent.data?.map((req) => (
              <li key={req.id} className="rounded-2xl border border-rule p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link to={`/talent/${req.talentId}`} className="inline-flex min-h-11 items-center font-display text-lg text-ink hover:text-[#8A4316]">{req.talentName}</Link>
                    {req.talentHeadline && <p className="text-sm text-ink/75">{req.talentHeadline}</p>}
                    <p className="mt-1 text-xs text-ink/65">{formatDate(req.createdAt)}</p>
                  </div>
                  <span className="rounded-full bg-ink/[0.05] px-3 py-1 text-xs text-ink/75">{label('talent.status', req.status)}</span>
                </div>
                {req.contact && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {req.contact.phone && (
                      <a href={`tel:${req.contact.phone.replace(/\s/g, '')}`} className={primaryButton}>
                        <Phone size={16} aria-hidden="true" /> {req.contact.phone}
                      </a>
                    )}
                    <a href={`mailto:${req.contact.email}`} className={`${secondaryButton} break-all`}>
                      <Mail size={16} aria-hidden="true" /> {req.contact.email}
                    </a>
                  </div>
                )}
                {req.status === 'pending' && (
                  <button type="button" className={`${secondaryButton} mt-4`} disabled={withdraw.isPending} onClick={() => withdraw.mutate({ id: req.id })}>
                    {t('talent.view.contact.withdraw')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </PageShell>
  );
}
