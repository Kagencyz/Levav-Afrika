// WP-0704: a cover-letter first draft from the member's profile and a job.
// Drafted in the browser from approved sentences; never stored on the server.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, Copy, Download, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { LetterDocument } from '@/components/cv/CvDocument';
import { LETTER_MAX, draftCoverLetter, joinList, matchedSkills } from '@/lib/coverLetter';
import { MainLetter } from '@/components/cv/MainLetter';
import { CheckLetter } from '@/components/jobs/CheckLetter';
import { PolishLetter } from '@/components/jobs/PolishLetter';
import { letterProfileFrom } from '@/lib/applyQueue';
import { PageShell, StateMessage, errorMessage, fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

const isUuid = (value: string | null): value is string => Boolean(value && /^[0-9a-f-]{36}$/i.test(value));

export default function CoverLetter() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [params] = useSearchParams();
  const jobId = params.get('job');
  const profile = trpc.talent.getOwnProfile.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const job = trpc.jobs.getById.useQuery({ id: jobId ?? '' }, { enabled: isUuid(jobId), retry: false });

  const [employer, setEmployer] = useState('');
  const [role, setRole] = useState('');
  const [body, setBody] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (job.data) {
      setEmployer(job.data.employerName);
      setRole(job.data.title);
    }
  }, [job.data]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${t('letter.title')} · Levav`;
    return () => { document.title = previous; };
  }, []);

  const p = profile.data;
  const letterProfile = useMemo(() => (p ? letterProfileFrom(p, user?.email) : null), [p, user?.email]);

  const jobSkills = job.data?.skills ?? [];
  const matched = letterProfile ? matchedSkills(letterProfile.skills, jobSkills) : [];
  const ready = employer.trim().length > 1 && role.trim().length > 1;

  const draft = (event?: FormEvent) => {
    event?.preventDefault();
    if (!letterProfile || !ready) return;
    setBody(draftCoverLetter(letterProfile, { employer, role, skills: jobSkills }));
    setCopied(false);
  };

  // Draft straight away when arriving from a job page.
  useEffect(() => {
    if (job.data && letterProfile && !body) {
      setBody(draftCoverLetter(letterProfile, { employer: job.data.employerName, role: job.data.title, skills: job.data.skills ?? [] }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.data, letterProfile]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (authLoading || (isAuthenticated && profile.isLoading)) {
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
    return <PageShell narrow><StateMessage heading title={t('cv.signin.title')} action={<Link to="/auth" className={primaryButton}>{t('cv.signin.action')}</Link>} /></PageShell>;
  }
  if (profile.isError) return <PageShell narrow><StateMessage heading title={errorMessage(profile.error)} /></PageShell>;
  if (!p) {
    return (
      <PageShell narrow>
        <StateMessage heading title={t('cv.noProfile.title')} body={t('cv.noProfile.body')} action={<Link to="/profile/create" className={primaryButton}>{t('cv.noProfile.action')}</Link>} />
      </PageShell>
    );
  }

  return (
    <PageShell narrow>
      <Link to="/cv" className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-ink/65 hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" /> {t('cv.title')}
      </Link>
      <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('letter.title')}</h1>
      <p className="mt-2 text-ink/75">{t('letter.subtitle')}</p>

      {!jobId && letterProfile && <MainLetter key={p.id} profile={letterProfile} />}

      {!jobId && <h2 className="mt-14 font-display text-2xl text-ink">{t('letter.main.one.title')}</h2>}
      <form onSubmit={draft} className="mt-8 space-y-4 rounded-2xl border border-rule p-5" aria-labelledby="lt-job">
        <h2 id="lt-job" className="font-display text-xl text-ink">{t('letter.job.heading')}</h2>
        {job.data ? (
          <p className="text-ink/80">{t('letter.job.levav', { role: job.data.title, employer: job.data.employerName })}</p>
        ) : (
          <p className="text-sm text-ink/65">{t('letter.job.typed')}</p>
        )}
        {!job.data && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lt-employer" className="block text-sm font-medium text-ink">{t('letter.job.employer')}</label>
              <input id="lt-employer" required minLength={2} maxLength={200} className={`${fieldClass} mt-2`} value={employer} onChange={(e) => setEmployer(e.target.value)} />
            </div>
            <div>
              <label htmlFor="lt-role" className="block text-sm font-medium text-ink">{t('letter.job.role')}</label>
              <input id="lt-role" required minLength={2} maxLength={160} className={`${fieldClass} mt-2`} value={role} onChange={(e) => setRole(e.target.value)} />
            </div>
          </div>
        )}
        {job.data && (
          <p className="text-sm text-ink/75">
            {matched.length ? t('letter.matched', { skills: joinList(matched) }) : t('letter.matched.none')}
          </p>
        )}
        <button type="submit" className={body ? secondaryButton : primaryButton} disabled={!ready}>
          {body ? t('letter.redraft') : t('letter.draft')}
        </button>
        {!ready && !job.data && <p className="text-xs text-ink/65">{t('letter.needJob')}</p>}
      </form>

      {body && (
        <section className="mt-8" aria-labelledby="lt-body-label">
          <h2 id="lt-body-label" className="font-display text-xl text-ink">{t('letter.body.label')}</h2>
          <p id="lt-body-hint" className="mt-1 text-xs text-ink/65">{t('letter.body.hint')}</p>
          <div className="mt-4 overflow-hidden rounded-lg border border-rule shadow-[0_24px_48px_-32px_rgba(20,18,15,0.35)]" role="group" aria-label={t('letter.preview')}>
            <LetterDocument from={{ ...letterProfile!, headline: p.headline, checked: p.vettingStatus === 'vetted' }} text={body} />
          </div>
          <label htmlFor="lt-body" className="mt-8 block font-medium text-ink">{t('letter.edit')}</label>
          <textarea
            id="lt-body"
            maxLength={LETTER_MAX}
            aria-describedby="lt-body-hint"
            rows={16}
            className={`${fieldClass} mt-3 font-sans leading-relaxed`}
            value={body}
            onChange={(e) => { setBody(e.target.value); setCopied(false); }}
          />
          {(job.data || ready) && <PolishLetter jobId={job.data?.id} typed={{ role: role.trim(), employer: employer.trim() }} letter={body} onChange={(text) => { setBody(text); setCopied(false); }} />}
          {(job.data || ready) && <CheckLetter jobId={job.data?.id} typed={{ role: role.trim(), employer: employer.trim() }} letter={body} />}
          <div className="mt-6 flex flex-wrap gap-2">
            {/* A plain form, so the file arrives the same way the CV does, on any phone. */}
            <form method="post" action="/api/my-letter">
              <input type="hidden" name="text" value={body} />
              <button type="submit" className={primaryButton} disabled={body.trim().length === 0 || body.length > LETTER_MAX}><Download size={16} aria-hidden="true" /> {t('letter.save')}</button>
            </form>
            <button type="button" className={secondaryButton} onClick={copy}>
              <Copy size={16} aria-hidden="true" /> {copied ? t('letter.copied') : t('letter.copy')}
            </button>
            <span className="sr-only" role="status">{copied ? t('letter.copied') : ''}</span>
          </div>
        </section>
      )}

    </PageShell>
  );
}
