import { useState } from 'react';
import { Link } from 'react-router';
import { ExternalLink, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t, type CopyKey } from '@/copy';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AdminCertificates } from '@/components/admin/AdminCertificates';
import { AdminSending } from '@/components/admin/AdminSending';
import { AdminPhotos } from '@/components/admin/AdminPhotos';
import { AdminShowcase } from '@/components/admin/AdminShowcase';
import { JobForm } from '@/components/jobs/JobForm';
import { AdminOverview } from '@/components/admin/AdminOverview';
import { ShareKit } from '@/components/admin/ShareKit';
import { JobScout } from '@/components/admin/JobScout';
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

function ReviewNote({ id, value, onChange, labelKey = 'jobs.admin.note' }: { id: string; value: string; onChange: (v: string) => void; labelKey?: CopyKey }) {
  return (
    <div className="mt-3">
      <label htmlFor={id} className="text-xs text-ink/65">{t(labelKey)}</label>
      <input id={id} maxLength={500} className={`${fieldClass} mt-1 text-sm`} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export default function AdminJobs() {
  const { user, isLoading } = useAuth();
  const isAdmin = user?.role === 'admin';
  const utils = trpc.useUtils();
  const queue = trpc.jobs.adminQueue.useQuery(undefined, { enabled: isAdmin });
  const vetting = trpc.talent.adminVettingQueue.useQuery(undefined, { enabled: isAdmin });
  const orgQueue = trpc.talent.adminOrganizationQueue.useQuery(undefined, { enabled: isAdmin });
  const certQueue = trpc.certificates.adminQueue.useQuery(undefined, { enabled: isAdmin });
  // Shared with the overview: how many adverts Levav has found that nobody has looked at yet.
  const overview = trpc.admin.overview.useQuery(undefined, { enabled: isAdmin, refetchOnWindowFocus: true });
  const photoQueue = trpc.photo.adminQueue.useQuery(undefined, { enabled: isAdmin });
  const workQueue = trpc.showcase.adminQueue.useQuery(undefined, { enabled: isAdmin });
  const reportedReviews = trpc.reviews.adminReported.useQuery(undefined, { enabled: isAdmin });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [formKey, setFormKey] = useState(0);
  const [tab, setTab] = useState('overview');
  const refresh = () => utils.jobs.adminQueue.invalidate();
  const vetTalent = trpc.talent.adminVetTalent.useMutation({ onSuccess: () => utils.talent.adminVettingQueue.invalidate() });
  const reviewOrg = trpc.talent.adminReviewOrganization.useMutation({ onSuccess: () => utils.talent.adminOrganizationQueue.invalidate() });
  const reviewCredit = trpc.jobs.adminReviewHireCredit.useMutation({ onSuccess: refresh });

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
  const mutationError = reviewJob.error ?? reviewBoost.error ?? closeJob.error ?? vetTalent.error ?? reviewOrg.error ?? reviewCredit.error;
  const vettingRows = vetting.data ?? [];
  const orgRows = orgQueue.data ?? [];

  return (
    <PageShell>
      <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('jobs.admin.title')}</h1>
      {mutationError && (
        <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{errorMessage(mutationError)}</p>
      )}

      {!data ? (
        <div className="flex justify-center py-20" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
        </div>
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="mt-6">
          <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-ink/[0.04] p-1">
            <TabsTrigger className="min-h-11" value="overview">{t('admin.tab.overview')}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="scout">{t('admin.tab.scout')}{overview.data && ` (${overview.data.jobs.adverts})`}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="review">{t('jobs.admin.tab.review', { count: data.pendingJobs.length })}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="payments">{t('jobs.admin.tab.payments', { count: data.pendingBoosts.length })}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="vetting">{t('jobs.admin.tab.vetting', { count: vettingRows.length })}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="photos">{t('photo.admin.tab', { count: (photoQueue.data?.length ?? 0) + (workQueue.data?.length ?? 0) + (reportedReviews.data?.length ?? 0) })}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="certificates">{t('cert.admin.tab', { count: certQueue.data?.length ?? 0 })}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="orgs">{t('jobs.admin.tab.orgs', { count: orgRows.length })}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="credits">{t('jobs.admin.tab.hireCredits', { count: data.pendingHireCredits.length })}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="share">{t('share.tab')}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="curate">{t('jobs.admin.tab.curate')}</TabsTrigger>
            <TabsTrigger className="min-h-11" value="curated">{t('jobs.admin.tab.curated')}</TabsTrigger>
          </TabsList>

          <TabsContent value="share" className="mt-6">
            <ShareKit />
          </TabsContent>

          <TabsContent value="certificates" className="mt-6">
            <AdminCertificates />
          </TabsContent>

          <TabsContent value="photos" className="mt-6">
            <AdminPhotos />
            <AdminShowcase />
          </TabsContent>

          <TabsContent value="overview" className="mt-6">
            <AdminOverview onOpenTab={setTab} />
            <AdminSending />
          </TabsContent>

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
                  {job.doubt && (
                    <p className="mt-3 rounded-xl border border-[#8A4316]/40 px-4 py-3 text-sm text-ink">{t('openToAll.admin.doubt', { words: job.doubt })}</p>
                  )}
                  <ReviewNote id={`rn-${job.id}`} value={notes[job.id] ?? ''} onChange={(v) => setNotes((n) => ({ ...n, [job.id]: v }))} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={primaryButton} disabled={reviewJob.isPending} onClick={() => reviewJob.mutate({ id: job.id, decision: 'approve', ...(job.doubt ? { openToAll: true as const } : {}) })}>
                      {t(job.doubt ? 'openToAll.admin.approve' : 'jobs.admin.approve')}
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

          <TabsContent value="vetting" className="mt-6">
            <p className="mb-4 text-sm text-ink/75">{t('jobs.admin.vetting.check')}</p>
            {vettingRows.length === 0 && <StateMessage title={t('jobs.admin.empty')} />}
            <ul className="grid gap-3">
              {vettingRows.map((person) => (
                <li key={person.id} className="rounded-2xl border border-rule bg-ink/[0.02] p-5">
                  <p className="font-display text-lg text-ink">{person.name}</p>
                  <p className="text-sm text-ink/75">{person.headline} · {[person.town, person.province].filter(Boolean).join(', ')}</p>
                  <p className="mt-1 text-sm text-ink/75">
                    {person.phone && <a href={`tel:${person.phone.replace(/\s/g, '')}`} className="inline-flex min-h-11 items-center hover:text-ink">{person.phone}</a>}
                    {' · '}
                    <a href={`mailto:${person.email}`} className="inline-flex min-h-11 items-center hover:text-ink">{person.email}</a>
                    {' · '}{formatDate(person.submittedAt)}
                  </p>
                  {person.bio && <p className="mt-3 line-clamp-6 whitespace-pre-line text-sm text-ink/75">{person.bio}</p>}
                  <p className="mt-3 text-sm text-ink/75">{(person.skills ?? []).join(' · ')}</p>
                  <ul className="mt-3 space-y-1 text-sm text-ink/75">
                    {person.experience.map((e) => <li key={e.id}>{e.title} · {e.organisationName} · {e.startYear}–{e.isCurrent ? t('talent.entry.present') : (e.endYear ?? '')}</li>)}
                    {person.education.map((e) => <li key={e.id}>{e.qualification} · {e.institution}</li>)}
                  </ul>
                  {person.cvLink && (
                    <a href={person.cvLink} target="_blank" rel="noopener noreferrer nofollow" className={`${secondaryButton} mt-3`}>
                      {t('talent.view.cv')} <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  )}
                  <ReviewNote labelKey="jobs.admin.vetting.note" id={`vn-${person.id}`} value={notes[person.id] ?? ''} onChange={(v) => setNotes((n) => ({ ...n, [person.id]: v }))} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={primaryButton} disabled={vetTalent.isPending} onClick={() => vetTalent.mutate({ talentId: person.id, decision: 'vet' })}>
                      {t('jobs.admin.vetting.vet')}
                    </button>
                    <button type="button" className={secondaryButton} disabled={vetTalent.isPending} onClick={() => vetTalent.mutate({ talentId: person.id, decision: 'reject', note: notes[person.id] || undefined })}>
                      {t('jobs.admin.vetting.reject')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </TabsContent>

          <TabsContent value="orgs" className="mt-6">
            <p className="mb-4 text-sm text-ink/75">{t('jobs.admin.org.check')}</p>
            {orgRows.length === 0 && <StateMessage title={t('jobs.admin.empty')} />}
            <ul className="grid gap-3">
              {orgRows.map((org) => (
                <li key={org.id} className="rounded-2xl border border-rule bg-ink/[0.02] p-5">
                  <p className="font-display text-lg text-ink">{org.name}</p>
                  <p className="text-sm text-ink/75">{[org.organizationType, org.industry, org.city].filter(Boolean).join(' · ')}</p>
                  {org.registrationNumber && <p className="mt-1 font-mono text-sm text-ink/80">{t('jobs.admin.org.reg', { number: org.registrationNumber })}</p>}
                  <p className="mt-1 text-sm text-ink/75">{[org.contactName, org.contactEmail, org.contactPhone].filter(Boolean).join(' · ')}</p>
                  {org.website && <p className="mt-1 break-all text-sm text-ink/75">{org.website}</p>}
                  {org.description && <p className="mt-3 line-clamp-4 text-sm text-ink/75">{org.description}</p>}
                  <ReviewNote labelKey="jobs.admin.org.note" id={`on-${org.id}`} value={notes[org.id] ?? ''} onChange={(v) => setNotes((n) => ({ ...n, [org.id]: v }))} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={primaryButton} disabled={reviewOrg.isPending} onClick={() => reviewOrg.mutate({ organizationId: org.id, decision: 'verify' })}>
                      {t('jobs.admin.org.verify')}
                    </button>
                    <button type="button" className={secondaryButton} disabled={reviewOrg.isPending} onClick={() => reviewOrg.mutate({ organizationId: org.id, decision: 'reject', note: notes[org.id] || undefined })}>
                      {t('jobs.admin.org.reject')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </TabsContent>

          <TabsContent value="credits" className="mt-6">
            {data.pendingHireCredits.length === 0 && <StateMessage title={t('jobs.admin.empty')} />}
            <ul className="grid gap-3">
              {data.pendingHireCredits.map((credit) => (
                <li key={credit.id} className="rounded-2xl border border-rule bg-ink/[0.02] p-5">
                  <p className="font-display text-lg text-ink">{formatMoney(credit.amount, credit.currency)}</p>
                  <p className="text-sm text-ink/75">{t('jobs.admin.hireCredit.line', { credits: credit.credits, org: credit.organizationName })}</p>
                  <p className="mt-2 font-mono text-sm text-ink/80">
                    {label('jobs.featured.provider', credit.provider)} · {credit.transactionRef} · {credit.payerPhone}
                  </p>
                  <p className="mt-2 text-sm text-amber-800">
                    {t('jobs.admin.payment.check', { amount: credit.amount, currency: credit.currency, ref: credit.transactionRef, phone: credit.payerPhone })}
                  </p>
                  <ReviewNote id={`cn-${credit.id}`} value={notes[credit.id] ?? ''} onChange={(v) => setNotes((n) => ({ ...n, [credit.id]: v }))} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={primaryButton} disabled={reviewCredit.isPending} onClick={() => reviewCredit.mutate({ id: credit.id, decision: 'confirm' })}>
                      {t('jobs.admin.confirm')}
                    </button>
                    <button type="button" className={secondaryButton} disabled={reviewCredit.isPending} onClick={() => reviewCredit.mutate({ id: credit.id, decision: 'reject', note: notes[credit.id] || undefined })}>
                      {t('jobs.admin.rejectPayment')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </TabsContent>

          <TabsContent value="scout" className="mt-6">
            <JobScout />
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
                    <p className="text-xs text-ink/65">
                      {job.reviewNote?.startsWith('AUTO_CLOSED_') && job.status === 'closed'
                        ? t(`jobs.admin.autoClosed.${job.reviewNote}` as CopyKey)
                        : job.status === 'open' && job.sourceMisses > 0 && job.sourceAttemptedAt
                          ? t('jobs.admin.curated.missing', { time: formatDate(job.sourceAttemptedAt) })
                          : job.status === 'open' && job.sourceAttemptedAt && (!job.sourceCheckedAt || new Date(job.sourceAttemptedAt) > new Date(job.sourceCheckedAt))
                            ? t('jobs.admin.curated.unreachable', { time: formatDate(job.sourceAttemptedAt) })
                          : job.sourceCheckedAt
                              ? t('jobs.admin.curated.checked', { time: formatDate(job.sourceCheckedAt) })
                              : t('jobs.admin.curated.notChecked')}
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
