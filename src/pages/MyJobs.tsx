import { useState } from 'react';
import { Link } from 'react-router';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { TRACKER_STAGES } from '@api/lib/jobsCatalog';
import { PageShell, StateMessage, errorMessage, fieldClass, label, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type Stage = (typeof TRACKER_STAGES)[number];

function NoteEditor({ jobId, initial }: { jobId: string; initial: string | null }) {
  const utils = trpc.useUtils();
  const [note, setNote] = useState(initial ?? '');
  const save = trpc.jobs.trackerSave.useMutation({ onSuccess: () => utils.jobs.trackerList.invalidate() });
  const list = utils.jobs.trackerList.getData();
  const stage = (list?.find((row) => row.jobId === jobId)?.stage ?? 'saved') as Stage;
  const dirty = note !== (initial ?? '');
  return (
    <div className="mt-3">
      <label htmlFor={`note-${jobId}`} className="text-xs text-white/50">{t('jobs.mine.note')}</label>
      <textarea
        id={`note-${jobId}`}
        rows={2}
        maxLength={1000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className={`${fieldClass} mt-1 text-sm`}
      />
      {dirty && (
        <button
          type="button"
          className={`${secondaryButton} mt-2`}
          disabled={save.isPending}
          onClick={() => save.mutate({ jobId, stage, note })}
        >
          {t('jobs.mine.note.save')}
        </button>
      )}
    </div>
  );
}

export default function MyJobs() {
  const utils = trpc.useUtils();
  const tracker = trpc.jobs.trackerList.useQuery();
  const setStage = trpc.jobs.trackerSave.useMutation({ onSuccess: () => utils.jobs.trackerList.invalidate() });
  const remove = trpc.jobs.trackerRemove.useMutation({ onSuccess: () => utils.jobs.trackerList.invalidate() });
  const withdraw = trpc.jobs.withdrawApplication.useMutation({ onSuccess: () => utils.jobs.trackerList.invalidate() });

  return (
    <PageShell narrow>
      <h1 className="font-display text-3xl text-white sm:text-4xl">{t('jobs.mine.title')}</h1>
      <p className="mt-2 text-white/60">{t('jobs.mine.subtitle')}</p>

      <div className="mt-8">
        {tracker.isLoading && (
          <div className="flex justify-center py-20" role="status">
            <Loader2 className="h-8 w-8 animate-spin text-[#C6FF34]" aria-hidden="true" />
            <span className="sr-only">{t('global.state.loading')}</span>
          </div>
        )}
        {tracker.isError && (
          <StateMessage
            title={t('global.error.generic.title')}
            action={<button type="button" className={secondaryButton} onClick={() => tracker.refetch()}>{t('global.action.retry')}</button>}
          />
        )}
        {tracker.data?.length === 0 && (
          <StateMessage
            title={t('jobs.mine.empty.title')}
            body={t('jobs.mine.empty.body')}
            action={<Link to="/opportunities" className={primaryButton}>{t('jobs.mine.empty.action')}</Link>}
          />
        )}
        {(withdraw.isError || setStage.isError) && (
          <p role="alert" className="mb-4 rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-200">
            {errorMessage(withdraw.error ?? setStage.error)}
          </p>
        )}
        <ul className="grid gap-3">
          {tracker.data?.map((row) => {
            const closed = row.jobStatus !== 'open' || new Date(row.expiresAt) < new Date()
              || (row.closesAt !== null && new Date(row.closesAt) < new Date());
            const canWithdraw = row.applicationId && row.applicationStatus
              && !['withdrawn', 'hired'].includes(row.applicationStatus);
            return (
              <li key={row.jobId} className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/jobs/${row.jobId}`} className="font-display text-lg text-white hover:text-[#C6FF34]">{row.title}</Link>
                    <p className="text-sm text-white/60">
                      {row.employerName}
                      {closed && <span className="ml-2 text-white/40">· {t('jobs.mine.jobClosed')}</span>}
                    </p>
                    {row.applicationStatus && (
                      <p className="mt-1 text-sm text-[#C6FF34]">
                        {t('jobs.mine.employerStatus', { status: label('jobs.application.status', row.applicationStatus) })}
                      </p>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-sm text-white/60">
                    {t('jobs.mine.stage')}
                    <select
                      className="rounded-lg border border-white/[0.12] bg-black px-3 py-2 text-white"
                      value={row.stage}
                      onChange={(event) => setStage.mutate({ jobId: row.jobId, stage: event.target.value as Stage })}
                    >
                      {TRACKER_STAGES.map((stage) => (
                        <option key={stage} value={stage}>{label('jobs.tracker.stage', stage)}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <NoteEditor jobId={row.jobId} initial={row.note} />
                <div className="mt-3 flex flex-wrap gap-2">
                  {canWithdraw && (
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={withdraw.isPending}
                      onClick={() => withdraw.mutate({ id: row.applicationId! })}
                    >
                      {t('jobs.mine.withdraw')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="min-h-11 px-3 text-sm text-white/50 hover:text-white"
                    onClick={() => remove.mutate({ jobId: row.jobId })}
                  >
                    {t('jobs.mine.remove')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </PageShell>
  );
}
