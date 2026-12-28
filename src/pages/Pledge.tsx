// PDR-0032: the Levav Pledge, taken one commitment at a time.
// Preamble, then each of the fifteen commitments ("Do you commit to this?"),
// then "My Declaration" and the signature (typed name and tick). The wording
// is the owner's, verbatim from COPY_DICTIONARY §30.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { PageShell, formatDate, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { safeNext } from '@/lib/pledgeGate';
import { PLEDGE_VERSION } from '@api/lib/pledgeVersion';

const TOTAL = 15;
const ITEMS = Array.from({ length: TOTAL }, (_, index) => index + 1);
const BELIEFS = [1, 2, 3] as const;
const DECLARATION = Array.from({ length: 14 }, (_, index) => index + 1);
const number = (n: number) => String(n).padStart(2, '0');

function Heading() {
  return (
    <>
      <p className="label-mono text-copper-deep">{t('pledge.kicker')}</p>
      <h1 className="mt-2 font-display text-3xl text-ink sm:text-4xl">{t('pledge.title')}</h1>
      <p className="mt-3 max-w-xl text-lg font-medium text-ink">{t('pledge.tagline')}</p>
    </>
  );
}

function Beliefs() {
  return (
    <div className="mt-6 max-w-xl space-y-4 text-lg leading-relaxed text-ink/80">
      {BELIEFS.map((n) => <p key={n}>{t(`pledge.belief${n}` as CopyKey)}</p>)}
    </div>
  );
}

function Declaration({ headingRef }: { headingRef?: React.Ref<HTMLHeadingElement> }) {
  return (
    <section aria-labelledby="pledge-declaration" className="mt-8 border-t border-ink pt-6">
      <h2 id="pledge-declaration" ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="font-display text-2xl text-ink focus:outline-none">
        {t('pledge.declaration.title')}
      </h2>
      <div className="mt-4 max-w-xl space-y-2 text-lg leading-relaxed text-ink">
        {DECLARATION.map((n) => <p key={n}>{t(`pledge.declaration.line${n}` as CopyKey)}</p>)}
      </div>
      <p className="mt-8 label-mono text-ink-muted">{t('pledge.closing.name')}</p>
      <p className="mt-1 text-sm text-ink/65">{t('pledge.closing.line')}</p>
    </section>
  );
}

/** The whole pledge at once, for someone who has already signed. */
function FullText() {
  return (
    <>
      <Beliefs />
      <p className="mt-4 max-w-xl text-lg font-medium text-ink">{t('pledge.lead')}</p>
      <ol className="mt-6 space-y-5 border-t border-ink pt-6">
        {ITEMS.map((n) => (
          <li key={n} className="flex gap-4">
            <span aria-hidden="true" className="w-8 shrink-0 font-display text-xl leading-7 tabular-nums text-copper-deep">{number(n)}</span>
            <div>
              <p className="text-lg font-semibold leading-7 text-ink">{t(`pledge.item${n}.title` as CopyKey)}</p>
              <p className="mt-1 text-base leading-relaxed text-ink/80">{t(`pledge.item${n}.body` as CopyKey)}</p>
            </div>
          </li>
        ))}
      </ol>
      <Declaration />
    </>
  );
}

export default function Pledge() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const forQuickwork = /^\/quickwork(?:[/?#]|$)/.test(next);
  const utils = trpc.useUtils();
  const status = trpc.pledge.status.useQuery(undefined, { retry: 1 });
  const sign = trpc.pledge.sign.useMutation({
    onSuccess: (data) => {
      utils.pledge.status.setData(undefined, data);
      navigate(next, { replace: true });
    },
  });
  /** 0 is the preamble, 1–15 the commitments, 16 the declaration and signature. */
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [tried, setTried] = useState(false);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const beginRef = useRef<HTMLButtonElement>(null);
  const visited = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const acceptRef = useRef<HTMLInputElement>(null);

  // Each new step starts at the top and its heading takes focus, so it is read out.
  useEffect(() => {
    if (step === 0) {
      // Coming back to the preamble lands on "Begin the pledge"; the first visit leaves focus alone.
      if (visited.current) beginRef.current?.focus();
      return;
    }
    visited.current = true;
    window.scrollTo({ top: 0 });
    stepHeading.current?.focus();
  }, [step]);

  const nameError = tried && name.trim().length < 2;
  const acceptError = tried && !accepted;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setTried(true);
    // A failed submit takes focus to the first field to fix, so its error is read out.
    if (name.trim().length < 2) return nameRef.current?.focus();
    if (!accepted) return acceptRef.current?.focus();
    if (sign.isPending) return;
    // The version this page's wording belongs to, never the server's: an old tab cannot sign a newer pledge.
    sign.mutate({ version: PLEDGE_VERSION, name: name.trim(), accept: true });
  }

  // Only approved copy reaches the member, never a server's raw message.
  const signError = !sign.error
    ? null
    : sign.error.message === 'PLEDGE_CHANGED'
      ? t('pledge.error.PLEDGE_CHANGED')
      : /PLEDGE_NAME_INVALID|too_small|too_big/.test(sign.error.message)
        ? t('pledge.error.name')
        : t('global.error.generic.title');
  // A tab built with older wording than the server's is told to reload before it can sign.
  const outdated = Boolean(status.data && status.data.version !== PLEDGE_VERSION && !status.data.signed);

  const backButton = (
    <button type="button" className={secondaryButton} onClick={() => setStep((current) => Math.max(0, current - 1))}>
      <ArrowLeft size={16} aria-hidden="true" />
      {t('pledge.back')}
    </button>
  );

  let body: React.ReactNode;
  if (status.isPending) {
    body = (
      <p role="status" className="mt-8 inline-flex items-center gap-2 text-sm text-ink/65">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        {t('pledge.loading')}
      </p>
    );
  } else if (status.isError) {
    body = <p role="alert" className="mt-8 text-sm text-red-800">{t('global.error.generic.title')}</p>;
  } else if (status.data.signed) {
    body = (
      <>
        <div className="mt-8 border-t border-rule pt-6">
          <p role="status" className="text-base text-ink">
            {t('pledge.signed', { name: status.data.signedName ?? '', date: formatDate(status.data.signedAt) })}
          </p>
          <button type="button" className={`${primaryButton} mt-5`} onClick={() => navigate(next, { replace: true })}>
            {t('pledge.continue')}
          </button>
        </div>
        <details className="mt-8">
          <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-md font-medium text-[#8A4316] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]">
            {t('pledge.readAll')}
          </summary>
          <FullText />
        </details>
      </>
    );
  } else if (outdated) {
    body = (
      <div className="mt-8">
        <p role="alert" className="text-base text-ink">{t('pledge.error.PLEDGE_CHANGED')}</p>
        <button type="button" className={`${primaryButton} mt-5`} onClick={() => window.location.reload()}>
          {t('pledge.reload')}
        </button>
      </div>
    );
  } else if (step === 0) {
    body = (
      <>
        <Beliefs />
        <div className="mt-8 max-w-xl border-t border-ink pt-6">
          <p className="text-lg font-semibold text-ink">
            {/* Talent who already have a profile are not setting one up. */}
            {forQuickwork ? t('notice.pledge.why') : status.data.required ? t('pledge.preamble.existing') : t('pledge.preamble')}
          </p>
          <p className="mt-2 text-base leading-relaxed text-ink/80">{t('pledge.preamble.how', { count: TOTAL })}</p>
          <p className="mt-4 text-base font-medium text-ink">{t('pledge.lead')}</p>
          <button ref={beginRef} type="button" className={`${primaryButton} mt-6`} onClick={() => setStep(1)}>{t('pledge.begin')}</button>
        </div>
      </>
    );
  } else if (step <= TOTAL) {
    body = (
      <div className="mt-8 max-w-xl border-t border-ink pt-6">
        <p className="label-mono text-ink-muted">{t('pledge.step', { n: step, total: TOTAL })}</p>
        <div
          className="mt-3 h-1 w-full overflow-hidden rounded-full bg-rule"
          role="progressbar"
          aria-label={t('pledge.step', { n: step, total: TOTAL })}
          aria-valuemin={1}
          aria-valuemax={TOTAL}
          aria-valuenow={step}
        >
          <div className="h-full bg-[#A8541F]" style={{ width: `${(step / TOTAL) * 100}%` }} />
        </div>
        <div className="mt-6 flex gap-4">
          <span aria-hidden="true" className="w-10 shrink-0 font-display text-3xl leading-9 tabular-nums text-copper-deep">{number(step)}</span>
          <div>
            <h2 ref={stepHeading} tabIndex={-1} className="font-display text-2xl leading-9 text-ink focus:outline-none">
              {t(`pledge.item${step}.title` as CopyKey)}
            </h2>
            <p className="mt-3 text-lg leading-relaxed text-ink/80">{t(`pledge.item${step}.body` as CopyKey)}</p>
          </div>
        </div>
        <p className="mt-8 text-base font-medium text-ink">{t('pledge.question')}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className={primaryButton} onClick={() => setStep(step + 1)}>{t('pledge.commit')}</button>
          {backButton}
        </div>
      </div>
    );
  } else {
    body = (
      <>
        <p className="mt-8 label-mono text-ink-muted">{t('pledge.lastStep')}</p>
        <Declaration headingRef={stepHeading} />
        <form onSubmit={submit} noValidate className="mt-8 max-w-xl border-t border-rule pt-6">
          <p className="text-sm text-ink/65">{t('pledge.before')}</p>
          <label htmlFor="pledge-name" className="mt-5 block text-sm font-medium text-ink">{t('pledge.name.label')}</label>
          <p id="pledge-name-help" className="mt-1 text-sm text-ink/65">{t('pledge.name.help')}</p>
          <input
            ref={nameRef}
            id="pledge-name"
            name="name"
            autoComplete="name"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={nameError || undefined}
            aria-describedby={nameError ? 'pledge-name-help pledge-name-error' : 'pledge-name-help'}
            className="mt-2 block w-full max-w-md rounded-xl border border-ink/25 bg-paper px-4 py-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]"
          />
          {nameError && <p id="pledge-name-error" role="alert" className="mt-2 text-sm text-red-800">{t('pledge.error.name')}</p>}

          <label className="mt-6 flex min-h-11 cursor-pointer items-start gap-3 text-base text-ink">
            <input
              ref={acceptRef}
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              aria-invalid={acceptError || undefined}
              aria-describedby={acceptError ? 'pledge-accept-error' : undefined}
              className="mt-1 h-5 w-5 shrink-0 accent-[#A8541F]"
            />
            <span className="font-medium">{t('pledge.accept')}</span>
          </label>
          {acceptError && <p id="pledge-accept-error" role="alert" className="mt-1 text-sm text-red-800">{t('pledge.error.accept')}</p>}

          {signError && <p role="alert" className="mt-4 text-sm text-red-800">{signError}</p>}

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="submit" className={primaryButton} aria-disabled={sign.isPending}>
              {sign.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {sign.isPending ? t('pledge.signing') : t('pledge.submit')}
            </button>
            {backButton}
          </div>
          <span role="status" className="sr-only">{sign.isPending ? t('pledge.signing') : ''}</span>
        </form>
      </>
    );
  }

  return (
    <PageShell narrow>
      <Heading />
      {body}
      <p className="mt-10 max-w-xl text-sm text-ink/65">{t('pledge.note')}</p>
    </PageShell>
  );
}
