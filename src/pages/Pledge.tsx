// PDR-0032: the Levav Pledge. Signed once, by typing your own name, before
// using the workspace. The wording comes from COPY_DICTIONARY §30.
import { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { PageShell, formatDate, primaryButton } from '@/components/jobs/jobUi';
import { safeNext } from '@/lib/pledgeGate';
import { PLEDGE_VERSION } from '@api/lib/pledgeVersion';

const ITEMS = Array.from({ length: 15 }, (_, index) => index + 1);
const BELIEFS = [1, 2, 3] as const;
const DECLARATION = Array.from({ length: 14 }, (_, index) => index + 1);

/** The owner's pledge, verbatim from COPY_DICTIONARY §30. */
function PledgeText() {
  return (
    <>
      <div className="mt-6 space-y-4 text-lg leading-relaxed text-ink/80">
        {BELIEFS.map((n) => <p key={n}>{t(`pledge.belief${n}` as CopyKey)}</p>)}
        <p className="font-medium text-ink">{t('pledge.lead')}</p>
      </div>
      <ol className="mt-8 space-y-6 border-t border-ink pt-6">
        {ITEMS.map((n) => (
          <li key={n} className="flex gap-4">
            <span aria-hidden="true" className="w-8 shrink-0 font-display text-xl leading-7 tabular-nums text-copper-deep">
              {String(n).padStart(2, '0')}
            </span>
            <div>
              <p className="text-lg font-semibold leading-7 text-ink">{t(`pledge.item${n}.title` as CopyKey)}</p>
              <p className="mt-1 text-base leading-relaxed text-ink/80">{t(`pledge.item${n}.body` as CopyKey)}</p>
            </div>
          </li>
        ))}
      </ol>
      <section aria-labelledby="pledge-declaration" className="mt-10 border-t border-ink pt-6">
        <h2 id="pledge-declaration" className="font-display text-2xl text-ink">{t('pledge.declaration.title')}</h2>
        <div className="mt-4 space-y-2 text-lg leading-relaxed text-ink">
          {DECLARATION.map((n) => <p key={n}>{t(`pledge.declaration.line${n}` as CopyKey)}</p>)}
        </div>
        <p className="mt-8 label-mono text-ink-muted">{t('pledge.closing.name')}</p>
        <p className="mt-1 text-sm text-ink/65">{t('pledge.closing.line')}</p>
      </section>
    </>
  );
}

export default function Pledge() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const utils = trpc.useUtils();
  const status = trpc.pledge.status.useQuery(undefined, { retry: 1 });
  const sign = trpc.pledge.sign.useMutation({
    onSuccess: (data) => {
      utils.pledge.status.setData(undefined, data);
      navigate(next, { replace: true });
    },
  });
  const [name, setName] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [tried, setTried] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const acceptRef = useRef<HTMLInputElement>(null);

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
      : sign.error.message === 'PLEDGE_TALENT_ONLY'
        ? t('pledge.error.PLEDGE_TALENT_ONLY')
      : /PLEDGE_NAME_INVALID|too_small|too_big/.test(sign.error.message)
        ? t('pledge.error.name')
        : t('global.error.generic.title');
  // A tab built with older wording than the server's is told to reload before it can sign.
  const outdated = Boolean(status.data && status.data.version !== PLEDGE_VERSION && !status.data.signed);

  return (
    <PageShell narrow>
      <p className="label-mono text-copper-deep">{t('pledge.kicker')}</p>
      <h1 className="mt-2 font-display text-3xl text-ink sm:text-4xl">{t('pledge.title')}</h1>
      <p className="mt-3 max-w-xl text-lg font-medium text-ink">{t('pledge.tagline')}</p>
      <PledgeText />

      <div className="mt-10 border-t border-rule pt-6">
        {status.isPending ? (
          <p role="status" className="inline-flex items-center gap-2 text-sm text-ink/65">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t('pledge.loading')}
          </p>
        ) : status.isError ? (
          <p role="alert" className="text-sm text-red-800">{t('global.error.generic.title')}</p>
        ) : !status.data.required && !status.data.signed ? (
          <div>
            <p className="text-base text-ink">{t('pledge.talentOnly')}</p>
            <Link to="/profile/create" className={`${primaryButton} mt-5`}>{t('pledge.talentOnly.action')}</Link>
          </div>
        ) : outdated ? (
          <div>
            <p role="alert" className="text-base text-ink">{t('pledge.error.PLEDGE_CHANGED')}</p>
            <button type="button" className={`${primaryButton} mt-5`} onClick={() => window.location.reload()}>
              {t('pledge.reload')}
            </button>
          </div>
        ) : status.data.signed ? (
          <div>
            <p role="status" className="text-base text-ink">
              {t('pledge.signed', { name: status.data.signedName ?? '', date: formatDate(status.data.signedAt) })}
            </p>
            <button type="button" className={`${primaryButton} mt-5`} onClick={() => navigate(next, { replace: true })}>
              {t('pledge.continue')}
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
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

            <button type="submit" className={`${primaryButton} mt-6`} aria-disabled={sign.isPending}>
              {sign.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {sign.isPending ? t('pledge.signing') : t('pledge.submit')}
            </button>
            <span role="status" className="sr-only">{sign.isPending ? t('pledge.signing') : ''}</span>
          </form>
        )}
        <p className="mt-8 max-w-xl text-sm text-ink/65">{t('pledge.note')}</p>
      </div>
    </PageShell>
  );
}
