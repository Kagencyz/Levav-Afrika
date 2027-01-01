import { useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { CheckCircle2, FileText, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { PageShell, StateMessage, errorMessage, fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { LETTER_MAX, draftCoverLetter } from '@/lib/coverLetter';
import { letterProfileFrom } from '@/lib/applyQueue';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';

export default function JobApply() {
  const { jobId = '' } = useParams();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const utils = trpc.useUtils();
  const isUuid = /^[0-9a-f-]{36}$/i.test(jobId);
  const job = trpc.jobs.getById.useQuery({ id: jobId }, { enabled: isUuid && isAuthenticated, retry: false });

  const own = trpc.talent.getOwnProfile.useQuery(undefined, { enabled: isAuthenticated, retry: false });

  // Both start from the profile, so nobody types what Levav already holds. What they type replaces it.
  const [typedPhone, setPhone] = useState<string | null>(null);
  const [typedLetter, setLetter] = useState<string | null>(null);
  const draft = useMemo(
    () => (job.data && own.data ? draftCoverLetter(letterProfileFrom(own.data, user?.email), { role: job.data.title, employer: job.data.employerName, skills: job.data.skills }) : ''),
    [job.data, own.data, user?.email],
  );
  const phone = typedPhone ?? own.data?.phone ?? '';
  const coverNote = typedLetter ?? draft;

  const submit = trpc.jobs.submitApplication.useMutation({
    onSuccess: () => {
      utils.jobs.getById.invalidate({ id: jobId });
      utils.jobs.trackerList.invalidate();
    },
  });

  if (!authLoading && !isAuthenticated) return <Navigate to="/auth?mode=signup" replace />;

  if (!isUuid || job.error?.data?.code === 'NOT_FOUND') {
    return (
      <PageShell narrow>
        <StateMessage
          title={t('jobs.detail.notfound.title')}
          body={t('jobs.detail.notfound.body')}
          action={<Link to="/opportunities" className={primaryButton}>{t('jobs.detail.back')}</Link>}
        />
      </PageShell>
    );
  }

  if (!job.data || own.isPending) {
    return (
      <PageShell narrow>
        <div className="flex justify-center py-24" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
          <span className="sr-only">{t('global.state.loading')}</span>
        </div>
      </PageShell>
    );
  }

  const data = job.data;

  if (submit.isSuccess || data.viewer?.applicationStatus) {
    return (
      <PageShell narrow>
        <div className="rounded-2xl border border-[#A8541F]/30 bg-[#A8541F]/[0.04] px-6 py-14 text-center" role="status">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#8A4316]" aria-hidden="true" />
          <p className="mt-4 font-display text-2xl text-ink">{t('jobs.apply.done.title')}</p>
          <p className="mt-2 text-ink/65">{t('jobs.apply.done.body')}</p>
          <Link to="/my-jobs" className={`${primaryButton} mt-6`}>{t('jobs.apply.done.action')}</Link>
        </div>
      </PageShell>
    );
  }

  if (!data.isOpen || data.applyMethod !== 'levav') {
    return (
      <PageShell narrow>
        <StateMessage
          title={data.isOpen ? t('jobs.apply.notLevav') : t('jobs.detail.closed.title')}
          action={<Link to={`/jobs/${data.id}`} className={secondaryButton}>{data.title}</Link>}
        />
      </PageShell>
    );
  }

  if (!data.viewerVetted) {
    return (
      <PageShell narrow>
        <StateMessage
          title={t('jobs.detail.apply.vetting.title')}
          body={t(own.data?.vettingStatus === 'pending' ? 'jobs.detail.apply.vetting.pending' : 'jobs.detail.apply.vetting.body')}
          action={own.data?.vettingStatus === 'pending' ? <Link to="/matches" className={primaryButton}>{t('workspace.now.checking.action')}</Link> : <Link to="/profile/create" className={primaryButton}>{t('jobs.detail.apply.vetting.action')}</Link>}
        />
      </PageShell>
    );
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit.mutate({
      jobId: data.id,
      phone: phone.trim(),
      coverNote: coverNote.trim(),
    });
  };

  return (
    <PageShell narrow>
      <Link to={`/jobs/${data.id}`} className="mb-6 inline-flex min-h-10 items-center text-sm text-ink/65 hover:text-ink">
        ← {data.title}
      </Link>
      <h1 className="font-display text-3xl leading-tight text-ink">{t('jobs.apply.title', { title: data.title })}</h1>
      <p className="mt-2 text-ink/65">{t(data.employerVerified ? 'jobs.apply.subtitle' : 'jobs.apply.subtitle.unchecked', { employer: data.employerName })}</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-6" noValidate={false}>
        <div>
          <label htmlFor="apply-phone" className="block text-sm font-medium text-ink">{t('jobs.apply.phone')}</label>
          <p id="apply-phone-hint" className="mt-1 text-sm text-ink/65">{t('jobs.apply.phone.hint')}</p>
          <input
            id="apply-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            pattern="\+?[0-9][0-9 ]{7,18}"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            aria-describedby="apply-phone-hint"
            className={`${fieldClass} mt-2`}
            placeholder="+260 97 1234567"
          />
        </div>

        <div>
          <label htmlFor="apply-note" className="block text-sm font-medium text-ink">{t('jobs.apply.note')}</label>
          <p id="apply-note-hint" className="mt-1 text-sm text-ink/65">{t('jobs.apply.note.hint')}</p>
          <textarea
            id="apply-note"
            required
            minLength={30}
            maxLength={LETTER_MAX}
            rows={14}
            value={coverNote}
            onChange={(event) => setLetter(event.target.value)}
            aria-describedby="apply-note-hint"
            className={`${fieldClass} mt-2 resize-y`}
          />
          <p className="mt-1 text-right text-xs text-ink/65">{coverNote.trim().length} / {LETTER_MAX}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-rule py-4">
          <p className="max-w-md text-ink/85">{t(data.employerVerified ? 'jobs.apply.cv.goes' : 'jobs.apply.cv.later')}</p>
          <Link to="/cv" target="_blank" className={secondaryButton}><FileText size={16} aria-hidden="true" /> {t('applyMany.cv')}</Link>
        </div>

        {submit.isError && (isAgeRequired(submit.error) ? (
          <AgeConfirmation onConfirmed={() => submit.reset()} />
        ) : (
          <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">
            {errorMessage(submit.error)}
          </p>
        ))}

        <button type="submit" className={`${primaryButton} w-full sm:w-auto`} disabled={submit.isPending || coverNote.trim().length > LETTER_MAX}>
          {submit.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {submit.isPending ? t('jobs.apply.sending') : t('jobs.apply.submit')}
        </button>
      </form>
    </PageShell>
  );
}
