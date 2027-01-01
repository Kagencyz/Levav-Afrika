// WP-0704: the member's CV, generated from their Levav profile (PDR-0022).
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Check, Download, FileText, Loader2, PenLine } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t, type CopyKey } from '@/copy';
import { CvDocument, bullets, type CvData } from '@/components/cv/CvDocument';
import { checkRules } from '@/lib/cvCheck';
import { ImproveCv } from '@/components/cv/ImproveCv';
import { PageShell, StateMessage, errorMessage, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

function gaps(data: CvData): CopyKey[] {
  const missing: CopyKey[] = [];
  if (!data.headline) missing.push('cv.check.headline');
  if (!data.summary) missing.push('cv.check.summary');
  if (!data.phone) missing.push('cv.check.phone');
  if (data.skills.length < 5) missing.push('cv.check.skills');
  if (data.experience.length === 0) missing.push('cv.check.experience');
  else if (data.experience.some((job) => bullets(job.description).length === 0)) missing.push('cv.check.bullets');
  if (data.education.length === 0) missing.push('cv.check.education');
  return missing;
}

export default function CvBuilder() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const profile = trpc.talent.getOwnProfile.useQuery(undefined, { enabled: isAuthenticated, retry: false });

  useEffect(() => {
    const previous = document.title;
    document.title = `${t('cv.title')} · Levav`;
    return () => { document.title = previous; };
  }, []);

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
    return (
      <PageShell narrow>
        <StateMessage heading title={t('cv.signin.title')} body={t('cv.noProfile.body')} action={<Link to="/auth" className={primaryButton}>{t('cv.signin.action')}</Link>} />
      </PageShell>
    );
  }
  if (profile.isError) return <PageShell narrow><StateMessage heading title={errorMessage(profile.error)} /></PageShell>;
  if (!profile.data) {
    return (
      <PageShell narrow>
        <StateMessage
          heading
          title={t('cv.noProfile.title')}
          body={t('cv.noProfile.body')}
          action={<Link to="/profile/create" className={primaryButton}>{t('cv.noProfile.action')}</Link>}
        />
      </PageShell>
    );
  }

  const p = profile.data;
  const data: CvData = {
    name: p.name,
    headline: p.headline,
    location: [...new Set([p.town, p.province].filter(Boolean))].join(', ') || null,
    phone: p.phone,
    email: user?.email ?? null,
    summary: p.bio,
    skills: p.skills ?? [],
    languages: (p.languages as string[] | null) ?? [],
    experience: p.experience,
    education: p.education,
    checked: p.vettingStatus === 'vetted',
  };
  const missing = gaps(data);

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink sm:text-5xl">{t('cv.title')}</h1>
          <p className="mt-3 max-w-2xl text-ink/75">{t('cv.subtitle')}</p>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[280px_1fr]">
        <aside className="space-y-6 lg:sticky lg:top-28 lg:h-fit">
          <div className="space-y-2">
            <a href="/api/my-cv?download=1" className={`${primaryButton} w-full`}><Download size={16} aria-hidden="true" /> {t('cv.download')}</a>
            <p className="text-xs text-ink/75">{t('cv.reuse')}</p>
            {!data.checked && <p className="text-xs text-ink/75">{t('cv.levavId.soon')}</p>}
            <Link to="/cv/cover-letter" className={`${secondaryButton} w-full`}>
              <FileText size={16} aria-hidden="true" /> {t('cv.coverLetter')}
            </Link>
            <Link to="/profile/create" className={`${secondaryButton} w-full`}>
              <PenLine size={16} aria-hidden="true" /> {t('cv.edit')}
            </Link>
          </div>

          <section aria-labelledby="cv-check" className="rounded-2xl border border-rule p-4">
            <h2 id="cv-check" className="text-sm font-medium text-ink">{t('cv.check.title')}</h2>
            {missing.length === 0 ? (
              <p className="mt-2 flex items-center gap-2 text-sm text-[#0E5A47]"><Check size={16} aria-hidden="true" /> {t('cv.check.done')}</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm text-ink/75">
                {missing.map((key) => (
                  <li key={key}>
                    <Link to="/profile/create" className="inline-flex min-h-11 items-center underline decoration-rule underline-offset-4 hover:text-ink">{t(key)}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <section aria-label={t('cv.preview')} className="min-w-0">
          <div className="overflow-hidden rounded-lg border border-rule bg-[#FFFFFF] shadow-[0_24px_48px_-32px_rgba(20,18,15,0.35)]">
            <CvDocument data={data} />
          </div>
          {user && <ImproveCv rules={checkRules(data)} data={data} userId={String(user.id)} />}
        </section>
      </div>

    </PageShell>
  );
}
