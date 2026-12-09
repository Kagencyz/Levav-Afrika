import { useState } from 'react';
import { Link } from 'react-router';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { JobForm } from '@/components/jobs/JobForm';
import {
  PageShell,
  StateMessage,
  errorMessage,
  fieldClass,
  formatDate,
  formatMoney,
  label,
  primaryButton,
  secondaryButton,
} from '@/components/jobs/jobUi';

function ReviewNote({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="mt-3">
      <label htmlFor={id} className="text-xs text-ink/65">{t('jobs.admin.note')}</label>
      <input id={id} maxLength={500} className={`${fieldClass} mt-1 text-sm`} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export default function AdminJobs() {
  const { user, isLoading } = useAuth();
  const isAdmin = user?.role === 'admin';
  const utils = trpc.useUtils();
  const queue = trpc.jobs.adminQueue.useQuery(undefined, { enabled: isAdmin });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [formKey, setFormKey] = useState(0);
  const refresh = () => utils.jobs.adminQueue.invalidate();

  const reviewJob = trpc.jobs.adminReviewJob.useMutation({ onSuccess: refresh });
  const reviewBoost = trpc.jobs.adminReviewBoost.useMutation({ onSuccess: refresh });
  const closeJob = trpc.jobs.adminClose.useMutation({ onSuccess: refresh });
  const curate = trpc.jobs.adminCreateCurated.useMutation({
    onSuccess: () => {
      refresh();
      setFormKey((k) => k + 1);
    },
  });

  if (isLoading) return null;
  if (!isAdmin) {
    return <PageShell narrow><StateMessage title={t('jobs.admin.forbidden')} /></PageShell>;
  }

  const data = queue.data;
  const mutationError = reviewJob.error ?? reviewBoost.error ?? closeJob.error;

  return (
    <PageShell narrow>
      <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('jobs.admin.title')}</h1>
      {mutationError && (
        <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{errorMessage(mutationError)}</p>
      )}

      {!data ? (
        <div className="flex justify-center py-20" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
        </div>
      ) : (
        <Tabs defaultValue="review" className="mt-6">
          <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-ink/[0.04] p-1">
            <TabsTrigger value="review">{t('jobs.admin.tab.review', { count: data.pendingJobs.length })}</TabsTrigger>
            <TabsTrigger value="payments">{t('jobs.admin.tab.payments', { count: data.pendingBoosts.length })}</TabsTrigger>
            <TabsTrigger value="curate">{t('jobs.admin.tab.curate')}</TabsTrigger>
            <TabsTrigger value="curated">{t('jobs.admin.tab.curated')}</TabsTrigger>
          </TabsList>

          <TabsContent value="review" className="mt-6">
            {data.pendingJobs.length === 0 && <StateMessage title={t('jobs.admin.empty')} />}
            <ul className="grid gap-3">
              {data.pendingJobs.map((job) => (
                <li key={job.id} className="rounded-2xl border border-rule bg-ink/[0.02] p-5">
                  <Link to={`/jobs/${job.id}`} className="font-display text-lg text-ink hover:text-[#8A4316]">{job.title}</Link>
                  <p className="text-sm text-ink/65">
                    {job.employerName} · {job.verificationStatus ?? ''} · {formatDate(job.createdAt)}
                  </p>
                  <p className="text-sm text-ink/65">{[job.contactEmail, job.contactPhone].filter(Boolean).join(' · ')}</p>
                  <p className="mt-3 line-clamp-6 whitespace-pre-line text-sm text-ink/75">{job.description}</p>
                  {(job.applyUrl || job.applyEmail) && <p className="mt-2 break-all text-sm text-ink/65">{job.applyUrl ?? job.applyEmail}</p>}
                  <ReviewNote id={`rn-${job.id}`} value={notes[job.id] ?? ''} onChange={(v) => setNotes((n) => ({ ...n, [job.id]: v }))} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={primaryButton} disabled={reviewJob.isPending} onClick={() => reviewJob.mutate({ id: job.id, decision: 'approve' })}>
                      {t('jobs.admin.approve')}
                    </button>
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={reviewJob.isPending}
                      onClick={() => reviewJob.mutate({ id: job.id, decision: 'reject', note: notes[job.id] || undefined })}
                    >
                      {t('jobs.admin.reject')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </TabsContent>

          <TabsContent value="payments" className="mt-6">
            {data.pendingBoosts.length === 0 && <StateMessage title={t('jobs.admin.empty')} />}
            <ul className="grid gap-3">
              {data.pendingBoosts.map((boost) => (
                <li key={boost.id} className="rounded-2xl border border-rule bg-ink/[0.02] p-5">
                  <p className="font-display text-lg text-ink">{formatMoney(boost.amount, boost.currency)} · {boost.days}d</p>
                  <p className="text-sm text-ink/65">{boost.jobTitle} · {boost.employerName}</p>
                  <p className="mt-2 font-mono text-sm text-ink/80">
                    {label('jobs.featured.provider', boost.provider)} · {boost.transactionRef} · {boost.payerPhone}
                  </p>
                  <p className="mt-2 text-sm text-amber-800">
                    {t('jobs.admin.payment.check', { amount: boost.amount, currency: boost.currency, ref: boost.transactionRef, phone: boost.payerPhone })}
                  </p>
                  <ReviewNote id={`bn-${boost.id}`} value={notes[boost.id] ?? ''} onChange={(v) => setNotes((n) => ({ ...n, [boost.id]: v }))} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={primaryButton} disabled={reviewBoost.isPending} onClick={() => reviewBoost.mutate({ id: boost.id, decision: 'confirm' })}>
                      {t('jobs.admin.confirm')}
                    </button>
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={reviewBoost.isPending}
                      onClick={() => reviewBoost.mutate({ id: boost.id, decision: 'reject', note: notes[boost.id] || undefined })}
                    >
                      {t('jobs.admin.rejectPayment')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </TabsContent>

          <TabsContent value="curate" className="mt-6">
            <p className="mb-6 text-sm text-ink/65">{t('jobs.admin.curate.body')}</p>
            {curate.isSuccess && <p role="status" className="mb-6 rounded-xl border border-[#A8541F]/30 p-4 text-sm text-[#8A4316]">{t('jobs.admin.curate.done')}</p>}
            <JobForm
              key={formKey}
              mode="curated"
              submitLabel={t('jobs.form.submit.create')}
              pending={curate.isPending}
              error={curate.error}
              onSubmit={(payload, extras) => curate.mutate({
                ...payload,
                applyMethod: payload.applyMethod === 'email' ? 'email' : 'external_url',
                employerName: extras.employerName ?? '',
                sourceName: extras.sourceName ?? '',
                sourceUrl: extras.sourceUrl ?? '',
              })}
            />
          </TabsContent>

          <TabsContent value="curated" className="mt-6">
            {data.curated.length === 0 && <StateMessage title={t('jobs.admin.empty')} />}
            <ul className="grid gap-2">
              {data.curated.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule px-4 py-3">
                  <div className="min-w-0">
                    <Link to={`/jobs/${job.id}`} className="text-ink hover:text-[#8A4316]">{job.title}</Link>
                    <p className="text-xs text-ink/65">
                      {job.employerName} · {job.sourceName} · {label('jobs.status', job.status)} · {formatDate(job.expiresAt)} · {job.applyClickCount}
                    </p>
                  </div>
                  {job.status === 'open' && (
                    <button type="button" className={secondaryButton} disabled={closeJob.isPending} onClick={() => closeJob.mutate({ id: job.id })}>
                      {t('jobs.admin.close')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </TabsContent>
        </Tabs>
      )}
    </PageShell>
  );
}
