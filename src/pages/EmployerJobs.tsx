import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ExternalLink, Loader2, Plus, Star } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { EMPLOYER_SETTABLE_STATUSES, MOMO_PROVIDERS } from '@api/lib/jobsCatalog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { JobForm, type JobPayload } from '@/components/jobs/JobForm';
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

type View = { kind: 'list' } | { kind: 'create' } | { kind: 'edit'; id: string } | { kind: 'applicants'; id: string; title: string };
type SettableStatus = (typeof EMPLOYER_SETTABLE_STATUSES)[number];
type Provider = (typeof MOMO_PROVIDERS)[number];

function Spinner() {
  return (
    <div className="flex justify-center py-20" role="status">
      <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
      <span className="sr-only">{t('global.state.loading')}</span>
    </div>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mb-6 inline-flex min-h-10 items-center gap-2 text-sm text-ink/65 hover:text-ink">
      <ArrowLeft size={16} aria-hidden="true" /> {t('jobs.employer.title')}
    </button>
  );
}

function CreateJob({ onDone }: { onDone: () => void }) {
  const utils = trpc.useUtils();
  const create = trpc.jobs.create.useMutation({
    onSuccess: () => {
      utils.jobs.listMine.invalidate();
      onDone();
    },
  });
  return (
    <>
      <BackLink onClick={onDone} />
      <h1 className="mb-8 font-display text-3xl text-ink">{t('jobs.form.title.create')}</h1>
      <JobForm
        mode="employer"
        submitLabel={t('jobs.form.submit.create')}
        pending={create.isPending}
        error={create.error}
        onSubmit={(payload: JobPayload, extras) => create.mutate({ ...payload, noFeeAttestation: extras.noFeeAttestation as true })}
      />
    </>
  );
}

function EditJob({ id, onDone }: { id: string; onDone: () => void }) {
  const utils = trpc.useUtils();
  const job = trpc.jobs.getForEdit.useQuery({ id });
  const update = trpc.jobs.update.useMutation({
    onSuccess: () => {
      utils.jobs.listMine.invalidate();
      utils.jobs.getById.invalidate({ id });
      onDone();
    },
  });
  if (!job.data) return <Spinner />;
  return (
    <>
      <BackLink onClick={onDone} />
      <h1 className="mb-8 font-display text-3xl text-ink">{t('jobs.form.title.edit')}</h1>
      <JobForm
        mode="employer"
        initial={job.data}
        submitLabel={t('jobs.form.submit.edit')}
        pending={update.isPending}
        error={update.error}
        onSubmit={(payload, extras) => update.mutate({ id, job: { ...payload, noFeeAttestation: extras.noFeeAttestation as true } })}
      />
    </>
  );
}

function Applicants({ id, title, onDone, onBuyCredits }: { id: string; title: string; onDone: () => void; onBuyCredits: () => void }) {
  const utils = trpc.useUtils();
  const applicants = trpc.jobs.applicants.useQuery({ jobId: id });
  const setStatus = trpc.jobs.setApplicationStatus.useMutation({
    onSuccess: () => {
      utils.jobs.applicants.invalidate({ jobId: id });
      utils.jobs.employerContext.invalidate();
    },
  });

  return (
    <>
      <BackLink onClick={onDone} />
      <h1 className="font-display text-3xl text-ink">{t('jobs.employer.applicants')}</h1>
      <p className="mt-1 text-ink/65">{title}</p>
      <HiresPanel onBuy={onBuyCredits} />
      <InterviewKitPanel jobId={id} />
      {setStatus.isError && (
        <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">
          {errorMessage(setStatus.error)}
        </p>
      )}
      <div className="mt-8">
        {applicants.isLoading && <Spinner />}
        {applicants.data?.length === 0 && <StateMessage title={t('jobs.employer.applicants.empty')} />}
        <ul className="grid gap-3">
          {applicants.data?.map((applicant) => (
            <li key={applicant.id} className="rounded-2xl border border-rule bg-ink/[0.02] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg text-ink">{applicant.applicantName}</p>
                  <p className="text-sm text-ink/65">
                    <a href={`tel:${applicant.applicantPhone.replace(/\s/g, '')}`} className="hover:text-ink">{applicant.applicantPhone}</a>
                    {' · '}
                    <a href={`mailto:${applicant.applicantEmail}`} className="hover:text-ink">{applicant.applicantEmail}</a>
                  </p>
                  <p className="mt-1 text-xs text-ink/65">{formatDate(applicant.createdAt)}</p>
                </div>
                {applicant.status === 'withdrawn' ? (
                  <span className="rounded-full bg-ink/[0.06] px-3 py-1 text-sm text-ink/65">{label('jobs.application.status', 'withdrawn')}</span>
                ) : (
                  <label className="flex items-center gap-2 text-sm text-ink/65">
                    {t('jobs.employer.applicants.status')}
                    <select
                      className="rounded-lg border border-rule bg-paper px-3 py-2 text-ink"
                      value={applicant.status === 'submitted' ? '' : applicant.status}
                      disabled={setStatus.isPending}
                      onChange={(event) => event.target.value && setStatus.mutate({ applicationId: applicant.id, status: event.target.value as SettableStatus })}
                    >
                      {applicant.status === 'submitted' && <option value="">{label('jobs.application.status', 'submitted')}</option>}
                      {EMPLOYER_SETTABLE_STATUSES.map((status) => (
                        <option key={status} value={status}>{label('jobs.application.status', status)}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {applicant.fit ? (
                <div className="mt-4 rounded-xl border border-rule p-3 text-sm">
                  <p className="font-medium text-ink">{t('jobs.employer.fit.label')}</p>
                  <p className="mt-1 text-ink/75">{t('jobs.employer.fit.matched', { matched: applicant.fit.matched.length, total: applicant.fit.required.length })}</p>
                  {applicant.fit.missing.length > 0 && (
                    <p className="mt-1 text-ink/75">{t('jobs.employer.fit.missing', { skills: applicant.fit.missing.join(', ') })}</p>
                  )}
                </div>
              ) : (
                <p className="mt-4 text-sm text-ink/65">{t(applicant.fitStatus === 'job_has_no_skills' ? 'jobs.employer.fit.noJobSkills' : 'jobs.employer.fit.none')}</p>
              )}
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink/75">{applicant.coverNote}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {applicant.cvLink && (
                  <a href={applicant.cvLink} target="_blank" rel="noopener noreferrer nofollow" className={secondaryButton}>
                    {t('jobs.employer.applicants.cv')} <ExternalLink size={14} aria-hidden="true" />
                  </a>
                )}
                {applicant.talentId && (
                  <Link to={`/talent/${applicant.talentId}`} className={secondaryButton}>{t('jobs.employer.applicants.profile')}</Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function FeatureDialog({ jobId, onClose }: { jobId: string | null; onClose: () => void }) {
  const utils = trpc.useUtils();
  const context = trpc.jobs.employerContext.useQuery();
  const [planCode, setPlanCode] = useState<'featured_7' | 'featured_30'>('featured_7');
  const [provider, setProvider] = useState<Provider>('mtn_momo');
  const [payerPhone, setPayerPhone] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const request = trpc.jobs.requestFeatured.useMutation({ onSuccess: () => utils.jobs.listMine.invalidate() });

  const payments = context.data?.payments;
  const plans = context.data?.plans ?? [];
  const plan = plans.find((p) => p.code === planCode);
  const providers = MOMO_PROVIDERS.filter((p) => (p === 'mtn_momo' ? payments?.mtnNumber : payments?.airtelNumber));

  const close = () => {
    request.reset();
    setTransactionRef('');
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!jobId) return;
    request.mutate({ jobId, planCode, provider, payerPhone: payerPhone.trim(), transactionRef: transactionRef.trim() });
  };

  return (
    <Dialog open={jobId !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-rule bg-[#FFFFFF] text-ink">
        <DialogHeader>
          <DialogTitle>{t('jobs.featured.title')}</DialogTitle>
          <DialogDescription className="text-ink/65">{t('jobs.featured.body')}</DialogDescription>
        </DialogHeader>

        {!payments?.enabled ? (
          <p className="text-sm text-ink/65">{t('jobs.featured.unavailable')}</p>
        ) : request.isSuccess ? (
          <p role="status" className="rounded-xl border border-[#A8541F]/30 p-4 text-sm text-[#8A4316]">{t('jobs.featured.done')}</p>
        ) : (
          <form onSubmit={submit} className="space-y-5">
            <fieldset className="grid gap-2">
              {plans.map((p) => (
                <label key={p.code} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-rule px-4 py-2 text-sm has-[:checked]:border-[#A8541F]">
                  <input type="radio" name="plan" value={p.code} checked={planCode === p.code} onChange={() => setPlanCode(p.code)} className="accent-[#A8541F]" />
                  {t('jobs.featured.plan', { days: p.days, amount: p.amount.toLocaleString('en-ZM') })}
                </label>
              ))}
            </fieldset>

            {plan && (
              <div className="rounded-xl bg-ink/[0.04] p-4 text-sm">
                <p className="font-medium text-ink">{t('jobs.featured.step1', { amount: plan.amount.toLocaleString('en-ZM'), name: payments.accountName ?? '' })}</p>
                <ul className="mt-2 space-y-1 font-mono text-ink/80">
                  {payments.mtnNumber && <li>{t('jobs.featured.mtn', { number: payments.mtnNumber })}</li>}
                  {payments.airtelNumber && <li>{t('jobs.featured.airtel', { number: payments.airtelNumber })}</li>}
                </ul>
                <p className="mt-3 text-ink/65">{t('jobs.featured.step2')}</p>
              </div>
            )}

            <div>
              <label htmlFor="fd-provider" className="block text-sm font-medium">{t('jobs.featured.provider')}</label>
              <select id="fd-provider" className={`${fieldClass} mt-2`} value={provider} onChange={(e) => setProvider(e.target.value as Provider)}>
                {providers.map((p) => <option key={p} value={p}>{label('jobs.featured.provider', p)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="fd-phone" className="block text-sm font-medium">{t('jobs.featured.payerPhone')}</label>
              <input id="fd-phone" type="tel" inputMode="tel" required className={`${fieldClass} mt-2`} value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} />
            </div>
            <div>
              <label htmlFor="fd-ref" className="block text-sm font-medium">{t('jobs.featured.ref')}</label>
              <input id="fd-ref" required minLength={4} maxLength={80} autoCapitalize="characters" className={`${fieldClass} mt-2 font-mono`} value={transactionRef} onChange={(e) => setTransactionRef(e.target.value)} />
            </div>

            {request.isError && (
              <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{errorMessage(request.error)}</p>
            )}
            <button type="submit" className={`${primaryButton} w-full`} disabled={request.isPending}>
              {request.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {t('jobs.featured.submit')}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Hires used against the free allowance plus confirmed credit (PDR-0021 §3). */
function HiresPanel({ onBuy }: { onBuy: () => void }) {
  const context = trpc.jobs.employerContext.useQuery();
  const hires = context.data?.hires;
  if (!hires) return null;
  const atLimit = hires.remaining === 0;
  return (
    <section className={`mt-6 rounded-2xl border p-5 ${atLimit ? 'border-[#A8541F]/40 bg-[#A8541F]/[0.04]' : 'border-rule'}`} aria-labelledby="hires-title">
      <p id="hires-title" className="font-display text-lg text-ink">
        {atLimit ? t('jobs.hires.limit.title') : t('jobs.hires.summary', { used: hires.used, allowance: hires.allowance })}
      </p>
      <p className="mt-1 text-sm text-ink/75">
        {atLimit ? t('jobs.hires.limit.body') : t('jobs.hires.free', { free: hires.freeHires })}
      </p>
      {atLimit && (
        context.data?.hireCreditPrice && context.data.payments.enabled ? (
          <button type="button" className={`${primaryButton} mt-4`} onClick={onBuy}>{t('jobs.hires.buy')}</button>
        ) : (
          <p className="mt-3 text-sm text-ink/75">
            {t('jobs.hires.unavailable')} <Link to="/contact" className="text-[#8A4316] underline underline-offset-4">{t('talent.gate.contact')}</Link>
          </p>
        )
      )}
    </section>
  );
}

function HireCreditDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const utils = trpc.useUtils();
  const context = trpc.jobs.employerContext.useQuery();
  const [credits, setCredits] = useState(1);
  const [provider, setProvider] = useState<Provider>('mtn_momo');
  const [payerPhone, setPayerPhone] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const request = trpc.jobs.requestHireCredits.useMutation({ onSuccess: () => utils.jobs.employerContext.invalidate() });
  const payments = context.data?.payments;
  const price = context.data?.hireCreditPrice ?? 0;
  const providers = MOMO_PROVIDERS.filter((p) => (p === 'mtn_momo' ? payments?.mtnNumber : payments?.airtelNumber));
  const total = (price * credits).toLocaleString('en-ZM');

  const close = () => {
    request.reset();
    setTransactionRef('');
    onClose();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    request.mutate({ credits, provider: providers.includes(provider) ? provider : providers[0]!, payerPhone: payerPhone.trim(), transactionRef: transactionRef.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-rule bg-[#FFFFFF] text-ink">
        <DialogHeader>
          <DialogTitle>{t('jobs.hires.buy')}</DialogTitle>
          <DialogDescription className="text-ink/65">{t('jobs.hires.dialog.body', { price: price.toLocaleString('en-ZM') })}</DialogDescription>
        </DialogHeader>
        {!payments?.enabled || !price ? (
          <p className="text-sm text-ink/65">{t('jobs.hires.unavailable')}</p>
        ) : request.isSuccess ? (
          <p role="status" className="rounded-xl border border-[#A8541F]/30 p-4 text-sm text-[#8A4316]">{t('jobs.hires.dialog.done')}</p>
        ) : (
          <form onSubmit={submit} className="space-y-5">
            <div>
              <label htmlFor="hc-credits" className="block text-sm font-medium">{t('jobs.hires.dialog.credits')}</label>
              <input id="hc-credits" type="number" inputMode="numeric" min={1} max={20} required className={`${fieldClass} mt-2`} value={credits} onChange={(e) => setCredits(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} />
            </div>
            <div className="rounded-xl bg-ink/[0.04] p-4 text-sm">
              <p className="font-medium text-ink">{t('jobs.hires.dialog.total', { total })}</p>
              <p className="mt-1 text-ink/75">{t('jobs.featured.step1', { amount: total, name: payments.accountName ?? '' })}</p>
              <ul className="mt-2 space-y-1 font-mono text-ink/80">
                {payments.mtnNumber && <li>{t('jobs.featured.mtn', { number: payments.mtnNumber })}</li>}
                {payments.airtelNumber && <li>{t('jobs.featured.airtel', { number: payments.airtelNumber })}</li>}
              </ul>
              <p className="mt-3 text-ink/65">{t('jobs.featured.step2')}</p>
            </div>
            <div>
              <label htmlFor="hc-provider" className="block text-sm font-medium">{t('jobs.featured.provider')}</label>
              <select id="hc-provider" className={`${fieldClass} mt-2`} value={provider} onChange={(e) => setProvider(e.target.value as Provider)}>
                {providers.map((p) => <option key={p} value={p}>{label('jobs.featured.provider', p)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="hc-phone" className="block text-sm font-medium">{t('jobs.featured.payerPhone')}</label>
              <input id="hc-phone" type="tel" inputMode="tel" required className={`${fieldClass} mt-2`} value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} />
            </div>
            <div>
              <label htmlFor="hc-ref" className="block text-sm font-medium">{t('jobs.featured.ref')}</label>
              <input id="hc-ref" required minLength={4} maxLength={80} autoCapitalize="characters" className={`${fieldClass} mt-2 font-mono`} value={transactionRef} onChange={(e) => setTransactionRef(e.target.value)} />
            </div>
            {request.isError && (
              <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{errorMessage(request.error)}</p>
            )}
            <button type="submit" className={`${primaryButton} w-full`} disabled={request.isPending}>
              {request.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {t('jobs.hires.dialog.submit')}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function EmployerJobs() {
  const [view, setView] = useState<View>({ kind: 'list' });
  const [featureJobId, setFeatureJobId] = useState<string | null>(null);
  const [buyCredits, setBuyCredits] = useState(false);
  const utils = trpc.useUtils();
  const context = trpc.jobs.employerContext.useQuery();
  const membership = context.data?.membership;
  const jobs = trpc.jobs.listMine.useQuery(undefined, { enabled: Boolean(membership) });
  const close = trpc.jobs.close.useMutation({ onSuccess: () => utils.jobs.listMine.invalidate() });

  const toList = () => {
    setView({ kind: 'list' });
    window.scrollTo(0, 0);
  };

  if (context.isLoading) return <PageShell narrow><Spinner /></PageShell>;

  if (!membership) {
    return (
      <PageShell narrow>
        <StateMessage
          title={t('jobs.employer.noOrg.title')}
          body={t('jobs.employer.noOrg.body')}
          action={<Link to="/employers" className={primaryButton}>{t('jobs.employer.noOrg.action')}</Link>}
        />
      </PageShell>
    );
  }

  if (view.kind === 'create') return <PageShell narrow><CreateJob onDone={toList} /></PageShell>;
  if (view.kind === 'edit') return <PageShell narrow><EditJob id={view.id} onDone={toList} /></PageShell>;
  if (view.kind === 'applicants') {
    return (
      <PageShell narrow>
        <Applicants id={view.id} title={view.title} onDone={toList} onBuyCredits={() => setBuyCredits(true)} />
        <HireCreditDialog open={buyCredits} onClose={() => setBuyCredits(false)} />
      </PageShell>
    );
  }

  const verified = membership.verificationStatus === 'verified';

  return (
    <PageShell narrow>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink/65">{membership.organizationName}</p>
          <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('jobs.employer.title')}</h1>
          <p className="mt-2 text-ink/65">{t('jobs.employer.subtitle')}</p>
        </div>
        <button type="button" className={primaryButton} onClick={() => setView({ kind: 'create' })}>
          <Plus size={16} aria-hidden="true" /> {t('jobs.employer.post')}
        </button>
      </div>

      {!verified && (
        <p className="mt-6 rounded-xl border border-rule bg-ink/[0.03] p-4 text-sm text-ink/70">{t('jobs.employer.review.note')}</p>
      )}
      {verified && (
        <p className="mt-6 text-sm">
          <Link to="/talent" className="inline-flex min-h-11 items-center text-[#8A4316] underline underline-offset-4">{t('talent.search.title')}</Link>
        </p>
      )}
      <HiresPanel onBuy={() => setBuyCredits(true)} />

      {close.isError && (
        <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{errorMessage(close.error)}</p>
      )}

      <div className="mt-8">
        {jobs.isLoading && <Spinner />}
        {jobs.data?.length === 0 && (
          <StateMessage
            title={t('jobs.employer.empty.title')}
            body={t('jobs.employer.empty.body')}
            action={<button type="button" className={primaryButton} onClick={() => setView({ kind: 'create' })}>{t('jobs.employer.post')}</button>}
          />
        )}
        <ul className="grid gap-3">
          {jobs.data?.map((job) => {
            const featured = job.featuredUntil && new Date(job.featuredUntil) > new Date();
            const editable = job.status === 'open' || job.status === 'pending_review';
            return (
              <li key={job.id} className="rounded-2xl border border-rule bg-ink/[0.02] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-lg text-ink">{job.title}</p>
                    <p className="mt-1 flex flex-wrap gap-2 text-xs">
                      <span className={job.status === 'open' ? 'rounded-full bg-[#A8541F] px-2.5 py-1 font-medium text-white' : 'rounded-full bg-ink/[0.08] px-2.5 py-1 text-ink/70'}>
                        {label('jobs.status', job.status)}
                      </span>
                      {featured && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#A8541F]/40 px-2.5 py-1 text-[#8A4316]">
                          <Star size={12} aria-hidden="true" /> {t('jobs.employer.featuredUntil', { date: formatDate(job.featuredUntil) })}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-sm text-ink/65">
                  {t('jobs.employer.stats', { views: job.viewCount, clicks: job.applyClickCount, applicants: job.applicantCount })}
                </p>
                {job.status === 'open' && <p className="mt-1 text-xs text-ink/65">{t('jobs.employer.expires', { date: formatDate(job.expiresAt) })}</p>}
                {job.status === 'rejected' && job.reviewNote && (
                  <p className="mt-2 text-sm text-red-800">{t('jobs.employer.reviewNote', { note: job.reviewNote })}</p>
                )}
                {job.latestBoost?.status === 'pending' && (
                  <p className="mt-2 text-sm text-amber-800">{t('jobs.employer.feature.pending')} · {formatMoney(job.latestBoost.amount)}</p>
                )}
                {job.latestBoost?.status === 'rejected' && (
                  <p className="mt-2 text-sm text-red-800">{t('jobs.employer.feature.rejected', { note: job.latestBoost.reviewNote ?? '' })}</p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {job.applyMethod === 'levav' && (
                    <button type="button" className={secondaryButton} onClick={() => setView({ kind: 'applicants', id: job.id, title: job.title })}>
                      {t('jobs.employer.applicants')} ({job.applicantCount})
                    </button>
                  )}
                  <Link to={`/jobs/${job.id}`} className={secondaryButton}>{t('jobs.employer.view')}</Link>
                  {editable && (
                    <button type="button" className={secondaryButton} onClick={() => setView({ kind: 'edit', id: job.id })}>{t('jobs.employer.edit')}</button>
                  )}
                  {editable && job.latestBoost?.status !== 'pending' && (
                    <button type="button" className={secondaryButton} onClick={() => setFeatureJobId(job.id)}>
                      <Star size={14} aria-hidden="true" /> {t('jobs.employer.feature')}
                    </button>
                  )}
                  {editable && (
                    <button
                      type="button"
                      className="min-h-11 px-3 text-sm text-ink/65 hover:text-red-800"
                      disabled={close.isPending}
                      onClick={() => window.confirm(t('jobs.employer.close.confirm')) && close.mutate({ id: job.id })}
                    >
                      {t('jobs.employer.close')}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <FeatureDialog jobId={featureJobId} onClose={() => setFeatureJobId(null)} />
      <HireCreditDialog open={buyCredits} onClose={() => setBuyCredits(false)} />
    </PageShell>
  );
}

function InterviewKitPanel({ jobId }: { jobId: string }) {
  const kit = trpc.jobs.interviewKit.useQuery({ jobId });
  if (kit.isLoading) return <Spinner />;
  if (kit.isError) return <p role="alert" className="mt-6 text-sm text-ink/75">{t('jobs.employer.kit.error')}</p>;
  if (!kit.data) return <p className="mt-6 text-sm text-ink/65">{t('jobs.employer.kit.none')}</p>;
  return (
    <section className="mt-6 rounded-2xl border border-rule p-5">
      <h2 className="font-display text-xl text-ink">{t('jobs.employer.kit.title')}</h2>
      <p className="mt-2 text-sm text-ink/75">{t('jobs.employer.kit.intro')}</p>
      <ol className="mt-4 grid gap-4">
        {kit.data.questions.map((item) => (
          <li key={`${item.kpi}-${item.question}`} className="border-t border-rule pt-4">
            <p className="text-ink">{item.question}</p>
            <p className="mt-1 text-xs text-ink/65">{t('jobs.employer.kit.measure', { measure: item.kpiLabel })}</p>
            <p className="mt-1 text-sm text-ink/75">{t('jobs.employer.kit.listen', { cue: item.listenFor })}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
