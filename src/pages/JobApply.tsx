import { useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { PageShell, StateMessage, errorMessage, fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';

export default function JobApply() {
  const { jobId = '' } = useParams();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const utils = trpc.useUtils();
  const isUuid = /^[0-9a-f-]{36}$/i.test(jobId);
  const job = trpc.jobs.getById.useQuery({ id: jobId }, { enabled: isUuid && isAuthenticated, retry: false });

  const own = trpc.talent.getOwnProfile.useQuery(undefined, { enabled: isAuthenticated, retry: false });

  const [phone, setPhone] = useState('');
  const [coverNote, setCoverNote] = useState('');
  const [cvLink, setCvLink] = useState('');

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

  if (!job.data) {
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
      cvLink: cvLink.trim() || undefined,
    });
  };

  return (
    <PageShell narrow>
      <Link to={`/jobs/${data.id}`} className="mb-6 inline-flex min-h-10 items-center text-sm text-ink/65 hover:text-ink">
        ← {data.title}
      </Link>
      <h1 className="font-display text-3xl leading-tight text-ink">{t('jobs.apply.title', { title: data.title })}</h1>
      <p className="mt-2 text-ink/65">{t('jobs.apply.subtitle', { employer: data.employerName })}</p>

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
            maxLength={4000}
            rows={7}
            value={coverNote}
            onChange={(event) => setCoverNote(event.target.value)}
            aria-describedby="apply-note-hint"
            className={`${fieldClass} mt-2 resize-y`}
          />
          <p className="mt-1 text-right text-xs text-ink/65">{coverNote.trim().length} / 4000</p>
        </div>

        <div>
          <label htmlFor="apply-cv" className="block text-sm font-medium text-ink">{t('jobs.apply.cv')}</label>
          <p id="apply-cv-hint" className="mt-1 text-sm text-ink/65">{t('jobs.apply.cv.hint')}</p>
          <input
            id="apply-cv"
            type="url"
            inputMode="url"
            value={cvLink}
            onChange={(event) => setCvLink(event.target.value)}
            aria-describedby="apply-cv-hint"
            className={`${fieldClass} mt-2`}
            placeholder="https://"
          />
        </div>

        <p className="text-sm text-ink/65">{t('jobs.apply.profileHint')}</p>

        {submit.isError && (isAgeRequired(submit.error) ? (
          <AgeConfirmation onConfirmed={() => submit.reset()} />
        ) : (
          <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">
            {errorMessage(submit.error)}
          </p>
        ))}

        <button type="submit" className={`${primaryButton} w-full sm:w-auto`} disabled={submit.isPending}>
          {submit.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {submit.isPending ? t('jobs.apply.sending') : t('jobs.apply.submit')}
        </button>
      </form>
    </PageShell>
  );
}
