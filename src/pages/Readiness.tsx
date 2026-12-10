// WP-0305: the member's own WRI (PDR-0023). Renders only what the server
// returns: bands, confidence bands and counts. No client code computes or
// stores a readiness value (PDR-0001).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Loader2, Lock } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t, type CopyKey } from '@/copy';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageShell, StateMessage, errorMessage, fieldClass, formatDate, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type Outputs = inferRouterOutputs<AppRouter>['wri'];
type Wri = NonNullable<Outputs['mine']['wri']>;
type Evidence = Outputs['myEvidence'][number];

const DISPUTE_OPTIONS = [
  ['did_not_happen', 'dispute.category.didnothappen'],
  ['inaccurate_detail', 'dispute.category.inaccurate'],
  ['unfair_characterisation', 'dispute.category.unfair'],
  ['wrong_person', 'dispute.category.wrongperson'],
  ['other', 'dispute.category.other'],
] as const;

const confidenceLabel = (band: string) => t(`wri.confidence.${band}.label` as CopyKey);
const bandLabel = (band: string | null) => (band ? t(`wri.band.${band}` as CopyKey) : t('wri.band.notMeasured'));
const typeLabel = (type: string) => {
  const key = `evidence.type.${type}`;
  return t(key as CopyKey);
};

function Summary({ wri }: { wri: Wri }) {
  const o = wri.overall;
  return (
    <section aria-labelledby="wri-summary" className="rounded-2xl border border-rule bg-ink/[0.02] p-6">
      <h2 id="wri-summary" className="font-display text-2xl text-ink sm:text-3xl">
        {t('wri.summary', { band: bandLabel(o.band), confidenceLabel: confidenceLabel(o.confidenceBand), covered: o.measured, total: o.total })}
      </h2>
      {o.confidenceBand === 'provisional' && <p className="mt-2 text-sm text-ink/75">{t('wri.confidence.provisional.body')}</p>}
      <p className="mt-4 text-xs text-ink/65">{t('wri.disclaimer')}</p>
    </section>
  );
}

function Dimensions({ wri }: { wri: Wri }) {
  return (
    <section aria-labelledby="wri-dims" className="space-y-3">
      <h2 id="wri-dims" className="font-display text-2xl text-ink">{t('wri.dimensions.heading')}</h2>
      <ul className="divide-y divide-rule rounded-2xl border border-rule">
        {wri.dimensions.map((d) => (
          <li key={d.key} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <span className="font-medium text-ink">{t(`wri.dimension.${d.key}` as CopyKey)}</span>
            {d.measured ? (
              <span className="text-sm text-ink/80">
                <span className="font-medium text-[#8A4316]">{bandLabel(d.band)}</span>
                {' · '}{confidenceLabel(d.confidenceBand)}
                {' · '}{d.evidenceCount === 1 ? t('wri.evidenceCount.one') : t('wri.evidenceCount', { count: d.evidenceCount })}
              </span>
            ) : (
              <span className="text-sm text-ink/65">{t(`wri.notMeasured.${d.notMeasuredReason ?? 'no_evidence'}` as CopyKey)}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink/65">{t('wri.band.help')}</p>
    </section>
  );
}

const DEFAULT_CATEGORY = 'inaccurate_detail' as const;

function DisputeDialog({ node, onClose, returnFocusTo }: { node: Evidence | null; onClose: () => void; returnFocusTo: React.RefObject<HTMLElement | null> }) {
  const utils = trpc.useUtils();
  const [category, setCategory] = useState<(typeof DISPUTE_OPTIONS)[number][0]>(DEFAULT_CATEGORY);
  const formRef = useRef<HTMLFormElement>(null);
  const lastNodeId = useRef<string | null>(null);
  if (node) lastNodeId.current = node.id;
  const [note, setNote] = useState('');
  const dispute = trpc.wri.disputeEvidence.useMutation({
    onSuccess: () => {
      utils.wri.myEvidence.invalidate();
      utils.wri.mine.invalidate();
    },
  });
  const close = () => {
    dispute.reset();
    setNote('');
    setCategory(DEFAULT_CATEGORY);
    onClose();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (node) dispute.mutate({ nodeId: node.id, category, note: note.trim() });
  };
  return (
    <Dialog open={Boolean(node)} onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto border-rule bg-[#FFFFFF] text-ink"
        onOpenAutoFocus={(event) => {
          // Start on the selected reason, not the first one.
          const checked = formRef.current?.querySelector<HTMLInputElement>('input[name=dispute-category]:checked');
          if (checked) {
            event.preventDefault();
            checked.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // After a dispute the record re-renders without its button: land on the record itself.
          const trigger = returnFocusTo.current;
          if (trigger?.isConnected) trigger.focus();
          else if (lastNodeId.current) document.getElementById(`evidence-${lastNodeId.current}`)?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{dispute.isSuccess ? t('dispute.submitted.title') : t('dispute.title')}</DialogTitle>
          <DialogDescription className="text-ink/65">{dispute.isSuccess ? t('dispute.submitted.body') : t('dispute.body')}</DialogDescription>
        </DialogHeader>
        {dispute.isSuccess ? (
          <p role="status" className="text-sm text-ink/80">{t('dispute.pending.review')}</p>
        ) : (
          <form ref={formRef} onSubmit={submit} className="space-y-5">
            <fieldset>
              <legend className="sr-only">{t('dispute.title')}</legend>
              <div className="grid gap-2">
                {DISPUTE_OPTIONS.map(([value, key]) => (
                  <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-rule px-3 has-[:checked]:border-[#A8541F] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#A8541F]">
                    <input type="radio" name="dispute-category" className="accent-[#A8541F]" checked={category === value} onChange={() => setCategory(value)} />
                    <span className="text-sm">{t(key)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="text-sm text-ink/75">{t('dispute.visibility.levav')}</p>
            <div>
              <label htmlFor="dispute-note" className="block text-sm font-medium">{t('dispute.statement.label')}</label>
              <p id="dispute-hint" className="mt-1 text-xs text-ink/65">{t('dispute.note.hint')}</p>
              <textarea id="dispute-note" aria-describedby="dispute-hint" required minLength={10} maxLength={1000} rows={4} className={`${fieldClass} mt-2`} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            {dispute.isError && (
              <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">
                {dispute.error.message === 'NOT_DISPUTABLE' ? t('dispute.notdisputable') : errorMessage(dispute.error)}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={primaryButton} disabled={dispute.isPending || note.trim().length < 10}>
                {dispute.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                {t('dispute.submit')}
              </button>
              <button type="button" className={secondaryButton} onClick={close}>{t('dispute.cancel')}</button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EvidenceList({ items, onDispute }: { items: Evidence[]; onDispute: (node: Evidence, trigger: HTMLElement) => void }) {
  return (
    <section aria-labelledby="wri-evidence" className="space-y-3">
      <h2 id="wri-evidence" className="font-display text-2xl text-ink">{t('evidence.centre.title')}</h2>
      <p className="text-sm text-ink/75">{t('evidence.centre.subtitle')}</p>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-rule p-4 text-sm text-ink/65">{t('evidence.empty.body')}</p>
      ) : (
        <ul className="grid gap-3">
          {items.map((node) => {
            // Who recorded it decides how it reads: your own claim, or someone else's record about you.
            const ownClaim = node.actorRelationship === 'self';
            const claim = 'claim' in node ? (node.claim as Record<string, unknown>) : null;
            const title = claim ? String(claim.title ?? claim.qualification ?? '') : '';
            const place = claim ? String(claim.organisationName ?? claim.institution ?? '') : '';
            return (
              <li key={node.id} id={`evidence-${node.id}`} tabIndex={-1} className={`rounded-2xl p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F] ${ownClaim ? 'border border-dashed border-ink/30' : 'border border-solid border-rule'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-ink">{typeLabel(node.evidenceType)}</p>
                    {title && <p className="text-sm text-ink/80">{title}{place ? ` · ${place}` : ''}</p>}
                    <p className="text-xs text-ink/65">{formatDate(node.occurredAt)}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs ${ownClaim ? 'border border-dashed border-ink/30 text-ink/70' : 'border border-solid border-[#0E5A47]/40 text-[#0E5A47]'}`}>
                    {node.level === 'E0' && !ownClaim ? t('evidence.source.other') : t(`evidence.level.${node.level.toLowerCase()}` as CopyKey)}
                  </span>
                </div>
                <p className="mt-2 text-xs text-ink/70">
                  {t(`evidence.visibility.${node.visibility}` as CopyKey)}
                  {' · '}
                  {node.status === 'active' && ownClaim
                    ? t('evidence.status.recorded')
                    : t(`evidence.status.${node.status}` as CopyKey)}
                  {' · '}
                  {node.eligibleDimensions.length
                    ? t('evidence.eligibility.some', { dimensions: node.eligibleDimensions.map((d) => t(`wri.dimension.${d}` as CopyKey)).join(', ') })
                    : t('evidence.eligibility.none')}
                </p>
                {'rated' in node && node.rated && node.rated.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-ink">{t('evidence.rated.heading')}</p>
                    <ul className="mt-1 space-y-1 text-sm text-ink/80">
                      {node.rated.map((r) => (
                        <li key={r.dimension}><span className="font-medium">{t(`wri.dimension.${r.dimension}` as CopyKey)}:</span> {r.behaviour}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {node.status === 'active' && node.actorRelationship !== 'self' && (
                  <button type="button" className={`${secondaryButton} mt-3`} onClick={(e) => onDispute(node, e.currentTarget)}>{t('dispute.action')}</button>
                )}
                {node.status === 'disputed' && <p className="mt-3 text-xs text-ink/70">{t('dispute.pending.review')}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function Readiness() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const mine = trpc.wri.mine.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const evidence = trpc.wri.myEvidence.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const [disputing, setDisputing] = useState<Evidence | null>(null);
  const disputeTrigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const previous = document.title;
    document.title = `${t('wri.page.title')} · Levav`;
    return () => { document.title = previous; };
  }, []);

  if (authLoading || (isAuthenticated && (mine.isLoading || evidence.isLoading))) {
    return (
      <PageShell narrow>
        <div className="flex justify-center py-24" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
          <span className="sr-only">{t('global.state.loading')}</span>
        </div>
      </PageShell>
    );
  }
  if (!isAuthenticated) {
    return <PageShell narrow><StateMessage heading title={t('wri.page.title')} body={t('wri.page.subtitle')} action={<Link to="/auth" className={primaryButton}>{t('talent.edit.signin.action')}</Link>} /></PageShell>;
  }
  if (mine.isError) return <PageShell narrow><StateMessage heading title={errorMessage(mine.error)} /></PageShell>;

  const wri = mine.data?.wri;
  const hasReadiness = Boolean(wri && wri.overall.measured > 0);

  return (
    <PageShell narrow>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('wri.page.title')}</h1>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rule px-3 py-1 text-xs text-ink/70">
          <Lock size={12} aria-hidden="true" /> {t('wri.page.private')}
        </span>
      </div>
      <p className="mt-2 max-w-2xl text-ink/75">{t('wri.page.subtitle')}</p>
      {mine.data?.updating && <p role="status" className="mt-4 text-sm text-[#8A4316]">{t('wri.updating')}</p>}

      <div className="mt-8 space-y-10">
        {hasReadiness && wri ? (
          <>
            <Summary wri={wri} />
            <Dimensions wri={wri} />
          </>
        ) : (
          <section className="rounded-2xl border border-rule bg-ink/[0.02] p-6" aria-labelledby="wri-none">
            <h2 id="wri-none" className="font-display text-2xl text-ink">{t('wri.confidence.none.label')}</h2>
            <p className="mt-2 text-sm text-ink/75">{t('wri.empty.body')}</p>
            <Link to="/profile/create" className={`${secondaryButton} mt-4`}>{t('wri.empty.action')}</Link>
          </section>
        )}
        {evidence.isError ? (
          <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{t('evidence.error')}</p>
        ) : (
          evidence.data && <EvidenceList items={evidence.data} onDispute={(node, trigger) => { disputeTrigger.current = trigger; setDisputing(node); }} />
        )}
        <p className="text-xs text-ink/65">{t('wri.model.provisional')}</p>
      </div>
      <DisputeDialog node={disputing} onClose={() => setDisputing(null)} returnFocusTo={disputeTrigger} />
    </PageShell>
  );
}
