import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  Loader2,
  Mail,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import { setHead } from '@/lib/pageHead';
import { trpc } from '@/providers/trpc';
import { useOwnTalentProfile } from '@/hooks/useOwnTalentProfile';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { JobText } from '@/components/jobs/JobText';
import { EmployerLogo } from '@/components/jobs/EmployerLogo';
import { AgeConfirmation } from '@/components/AgeConfirmation';
import {
  PageShell,
  StateMessage,
  formatDate,
  formatSalary,
  label,
  locationLabel,
  postedLabel,
  primaryButton,
  secondaryButton,
} from '@/components/jobs/jobUi';

const PERIOD_TO_SCHEMA: Record<string, string> = { hour: 'HOUR', day: 'DAY', month: 'MONTH', year: 'YEAR' };
const TYPE_TO_SCHEMA: Record<string, string> = {
  full_time: 'FULL_TIME',
  part_time: 'PART_TIME',
  contract: 'CONTRACTOR',
  temporary: 'TEMPORARY',
  internship: 'INTERN',
};

export default function JobDetail() {
  const { id = '' } = useParams();
  const { isAuthenticated } = useAuth();
  const { profile: ownProfile } = useOwnTalentProfile(isAuthenticated);
  const utils = trpc.useUtils();
  const isUuid = /^[0-9a-f-]{36}$/i.test(id);

  const job = trpc.jobs.getById.useQuery({ id }, { enabled: isUuid, retry: false });
  const sending = trpc.applications.status.useQuery(undefined, { enabled: isAuthenticated && job.data?.applyMethod === 'email', retry: false });
  const emails = trpc.applications.list.useQuery(undefined, { enabled: isAuthenticated && job.data?.applyMethod === 'email', retry: false });
  const recordView = trpc.jobs.recordView.useMutation();
  const showDocument = trpc.jobs.adminShowDocument.useMutation({ onSuccess: () => utils.jobs.getById.invalidate({ id }) });
  const recordClick = trpc.jobs.recordApplyClick.useMutation();
  const save = trpc.jobs.trackerSave.useMutation({ onSuccess: () => utils.jobs.getById.invalidate({ id }) });
  const remove = trpc.jobs.trackerRemove.useMutation({ onSuccess: () => utils.jobs.getById.invalidate({ id }) });

  // On a phone the way to apply stays in reach once the first button has scrolled away.
  const actions = useRef<HTMLDivElement>(null);
  const [actionsPassed, setActionsPassed] = useState(false);
  const loaded = Boolean(job.data);
  useEffect(() => {
    const apply = actions.current?.firstElementChild;
    if (!apply) return;
    const watcher = new IntersectionObserver(([entry]) => setActionsPassed(Boolean(entry && !entry.isIntersecting && entry.boundingClientRect.top < 0)));
    watcher.observe(apply);
    return () => watcher.disconnect();
    // The button is replaced once we know whether Levav can send for this member.
  }, [loaded, sending.data, emails.data]);

  const viewed = useRef(false);
  useEffect(() => {
    if (job.data?.isOpen && !job.data.canManage && !viewed.current) {
      viewed.current = true;
      recordView.mutate({ id });
    }
  }, [job.data, id, recordView]);

  const data = job.data;

  // Every job, wherever the advert came from, tells search engines and shared links which job it is (PDR-0060).
  const missing = !isUuid || job.error?.data?.code === 'NOT_FOUND';
  useEffect(() => {
    if (missing) {
      setHead({ title: t('seo.jobs.title'), description: t('seo.jobs.description'), path: '/opportunities', index: false });
    } else if (data) {
      const words = { title: data.title, employer: data.employerName, place: data.city ?? data.province ?? data.country };
      setHead({ title: t('seo.job.title', words), description: t('seo.job.description', words), path: `/jobs/${data.id}`, index: data.isOpen });
    }
  }, [data, missing]);

  // Google for Jobs structured data, only for jobs Levav hosts itself.
  useEffect(() => {
    if (!data?.isOpen || data.source !== 'employer') return;
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.text = JSON.stringify({
      '@context': 'https://schema.org/',
      '@type': 'JobPosting',
      title: data.title,
      description: data.description,
      datePosted: data.publishedAt,
      validThrough: data.closesAt ?? data.expiresAt,
      employmentType: TYPE_TO_SCHEMA[data.employmentType],
      hiringOrganization: { '@type': 'Organization', name: data.employerName, sameAs: data.organizationWebsite ?? undefined },
      jobLocationType: data.workMode === 'remote' ? 'TELECOMMUTE' : undefined,
      applicantLocationRequirements: data.workMode === 'remote' ? { '@type': 'Country', name: data.country } : undefined,
      jobLocation: data.workMode === 'remote' ? undefined : {
        '@type': 'Place',
        address: {
          '@type': 'PostalAddress',
          addressLocality: data.city ?? undefined,
          addressRegion: data.province ?? undefined,
          addressCountry: 'ZM',
        },
      },
      baseSalary: data.salaryPeriod && (data.salaryMin ?? data.salaryMax) !== null ? {
        '@type': 'MonetaryAmount',
        currency: data.salaryCurrency,
        value: {
          '@type': 'QuantitativeValue',
          minValue: data.salaryMin ?? undefined,
          maxValue: data.salaryMax ?? undefined,
          unitText: PERIOD_TO_SCHEMA[data.salaryPeriod],
        },
      } : undefined,
      directApply: data.applyMethod === 'levav',
    });
    document.head.appendChild(script);
    return () => script.remove();
  }, [data]);

  if (missing) {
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

  if (job.isError) {
    return (
      <PageShell narrow>
        <StateMessage
          title={t('jobs.search.error')}
          action={<button type="button" className={secondaryButton} onClick={() => job.refetch()}>{t('global.action.retry')}</button>}
        />
      </PageShell>
    );
  }

  if (!data) {
    return (
      <PageShell narrow>
        <div className="flex justify-center py-24" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
          <span className="sr-only">{t('global.state.loading')}</span>
        </div>
      </PageShell>
    );
  }

  const salary = formatSalary(data);
  const saved = Boolean(data.viewer?.trackerStage);
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/jobs/${data.id}` : '';
  const shareText = t('jobs.detail.share.text', { title: data.title, employer: data.employerName, url: shareUrl });

  // Applying inside Levav needs a vetted profile (PDR-0021); other jobs need only an account (PDR-0043).
  const vettingGate = (
    <div className="w-full rounded-2xl border border-[#A8541F]/30 bg-[#A8541F]/[0.04] p-5">
      {ownProfile?.vettingStatus === 'pending' ? (
        <p className="text-sm text-ink/80">{t('jobs.detail.apply.vetting.pending')}</p>
      ) : (
        <>
          <p className="font-display text-lg text-ink">{t('jobs.detail.apply.vetting.title')}</p>
          <p className="mt-1 text-sm text-ink/75">{t('jobs.detail.apply.vetting.body')}</p>
          <Link to="/profile/create" className={`${primaryButton} mt-4`}>{t('jobs.detail.apply.vetting.action')}</Link>
        </>
      )}
    </div>
  );

  // An admin can manage every advert, but is still a member who may apply. Only the employer's own advert has no one to apply to.
  const ownAdvert = data.canManage && data.source === 'employer';

  const applyAction = (() => {
    if (!data.isOpen) return null;
    if (!isAuthenticated && !data.canManage) {
      return <Link to="/auth?mode=signup" className={`${primaryButton} w-full sm:w-auto`}>{t('jobs.detail.apply.signin')}</Link>;
    }
    if (data.applyMethod === 'levav' && data.viewer?.applicationStatus) {
      return (
        <p className="rounded-xl border border-[#A8541F]/30 px-4 py-3 text-sm text-[#8A4316]">
          {t('jobs.detail.applied', { status: label('jobs.application.status', data.viewer.applicationStatus) })}
        </p>
      );
    }
    if (data.applyMethod === 'levav' && !data.viewerVetted && !data.canManage) return vettingGate;
    if (data.applyMethod === 'levav') {
      if (data.viewer?.applicationStatus) {
        return (
          <p className="rounded-xl border border-[#A8541F]/30 px-4 py-3 text-sm text-[#8A4316]">
            {t('jobs.detail.applied', { status: label('jobs.application.status', data.viewer.applicationStatus) })}
          </p>
        );
      }
      return isAuthenticated
        ? <Link to={`/apply/${data.id}`} className={`${primaryButton} w-full sm:w-auto`}>{t('jobs.detail.apply.levav')}</Link>
        : <Link to="/auth?mode=signup" className={`${primaryButton} w-full sm:w-auto`}>{t('jobs.detail.apply.signin')}</Link>;
    }
    // Applying is for members who have confirmed they are 18 (PDR-0037); the server withholds the route until then.
    if (!data.viewerAdult && !data.canManage) return <div className="w-full"><AgeConfirmation onConfirmed={() => void utils.jobs.getById.invalidate({ id })} /></div>;
    if (data.applyMethod === 'external_url' && data.applyUrl) {
      return (
        <a
          href={data.applyUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={() => {
            recordClick.mutate({ id: data.id });
            if (isAuthenticated && !data.viewer?.trackerStage) save.mutate({ jobId: data.id, stage: 'saved' });
          }}
          className={`${primaryButton} w-full sm:w-auto`}
        >
          {t(data.applyOnBoard ? 'jobs.detail.apply.advert' : 'jobs.detail.apply.external')} <ExternalLink size={16} aria-hidden="true" />
        </a>
      );
    }
    if (data.applyMethod === 'email' && data.applyEmail) {
      const emailed = emails.data?.find((item) => item.jobId === data.id);
      if (emailed?.status === 'sent') {
        return <p className="w-full rounded-xl border border-malachite/30 px-4 py-3 text-sm font-medium text-malachite [overflow-wrap:anywhere]">{t('send.mine.sent', { email: emailed.toEmail, date: formatDate(emailed.sentAt ?? emailed.attemptedAt) })}</p>;
      }
      if (sending.data?.available && sending.data.checked && (sending.data.left > 0 || emailed?.status === 'unknown') && isAuthenticated && data.viewerAdult && !ownAdvert && (!data.viewer?.trackerStage || data.viewer.trackerStage === 'saved')) {
        return <Link to={`/matches/apply?jobs=${data.id}`} className={`${primaryButton} w-full sm:w-auto`}><Mail size={16} aria-hidden="true" /> {t('send.entry')}</Link>;
      }
      return (
        <a
          href={`mailto:${data.applyEmail}?subject=${encodeURIComponent(data.title)}`}
          onClick={() => recordClick.mutate({ id: data.id })}
          className={`${primaryButton} w-full sm:w-auto`}
        >
          <Mail size={16} aria-hidden="true" /> {t('jobs.detail.apply.email')}
        </a>
      );
    }
    return null;
  })();

  const facts: [string, string][] = [
    [t('jobs.detail.fact.location'), locationLabel(data)],
    ...(data.closesAt ? [[t('jobs.detail.fact.closes'), formatDate(data.closesAt)] as [string, string]] : []),
    ...(salary ? [[t('jobs.detail.fact.pay'), salary] as [string, string]] : []),
    [t('jobs.detail.fact.type'), label('jobs.type', data.employmentType)],
    [t('jobs.detail.fact.mode'), label('jobs.workMode', data.workMode)],
    [t('jobs.detail.fact.level'), label('jobs.seniority', data.seniority)],
  ];
  // The profile-check notice is too long for the bar: it stays in the page.
  const canActNow = !isAuthenticated || (data.applyMethod === 'levav' ? data.viewerVetted : data.viewerAdult);
  const barAction = data.isOpen && !emails.data?.some((item) => item.jobId === data.id && item.status === 'sent') && !ownAdvert && canActNow && !data.viewer?.applicationStatus ? applyAction : null;

  return (
    <PageShell narrow>
      <Link to="/opportunities" className="mb-6 inline-flex min-h-10 items-center gap-2 text-sm text-ink/65 hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" /> {t('jobs.detail.back')}
      </Link>

      {!data.isOpen && (
        <div className="mb-6 rounded-xl border border-ink/[0.14] bg-ink/[0.04] p-4" role="status">
          <p className="font-medium text-ink">
            {data.canManage ? label('jobs.status', data.status) : t('jobs.detail.closed.title')}
          </p>
          {!data.canManage && <p className="mt-1 text-sm text-ink/65">{t('jobs.detail.closed.body')}</p>}
        </div>
      )}

      <article>
        <header className="border-b border-rule pb-6">
          <EmployerLogo name={data.employerName} className="mb-5 h-16 w-16" />
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink [overflow-wrap:anywhere] sm:text-4xl">{data.title}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink/70">
            <span>{data.employerName}</span>
            {data.employerVerified && (
              <span className="inline-flex items-center gap-1 text-sm text-[#8A4316]">
                <BadgeCheck size={16} aria-hidden="true" /> {t('jobs.card.verified')}
              </span>
            )}
          </p>
          <dl className="mt-6 grid grid-cols-2 gap-x-6 border-t border-rule sm:grid-cols-3">
            {facts.map(([name, value]) => (
              <div key={name} className="border-b border-rule py-3">
                <dt className="text-sm text-ink/65">{name}</dt>
                <dd className="mt-0.5 font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          <div ref={actions} className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {applyAction}
            {ownProfile && data.isOpen && !ownAdvert && (
              <Link to={`/cv/cover-letter?job=${data.id}`} className={secondaryButton}>{t('letter.entry')}</Link>
            )}
            {isAuthenticated && data.isOpen && (
              <button
                type="button"
                className={secondaryButton}
                aria-pressed={saved}
                disabled={save.isPending || remove.isPending}
                onClick={() => (saved ? remove.mutate({ jobId: data.id }) : save.mutate({ jobId: data.id, stage: 'saved' }))}
              >
                {saved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
                {saved ? t('jobs.detail.saved') : t('jobs.detail.save')}
              </button>
            )}
            {data.isOpen && (
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={secondaryButton}
              >
                <Share2 size={16} aria-hidden="true" /> {t('jobs.detail.share')}
              </a>
            )}
            {data.canManage && data.source === 'employer' && (
              <Link to="/employer/jobs" className={secondaryButton}>{t('jobs.detail.manage')}</Link>
            )}
          </div>
          {data.stats && (
            <p className="mt-3 text-sm text-ink/65">
              {t('jobs.detail.stats', { views: data.stats.viewCount, clicks: data.stats.applyClickCount })}
            </p>
          )}
        </header>

        <section className="mt-8">
          <h2 className="font-display text-xl text-ink">{t('jobs.detail.about')}</h2>
          <JobText text={data.description} />
          {data.detailsUrl && (
            <a href={data.detailsUrl} target="_blank" rel="noopener noreferrer nofollow" className={`${secondaryButton} mt-5`}>
              {t('job.details.document')} <ExternalLink size={16} aria-hidden="true" />
            </a>
          )}
          {data.detailsUrl && data.canManage && data.source === 'curated' && (
            <div className="mt-3 text-sm text-ink/80">
              <p role="status">{t(data.detailsUrlShown ? 'job.details.admin.shown' : 'job.details.admin.hidden')}</p>
              <button type="button" className={`${secondaryButton} mt-2`} aria-disabled={showDocument.isPending} onClick={() => !showDocument.isPending && showDocument.mutate({ id, show: !data.detailsUrlShown })}>
                {t(data.detailsUrlShown ? 'job.details.admin.hide' : 'job.details.admin.show')}
              </button>
              {showDocument.isError && <p role="alert" className="mt-2 text-red-800">{t('global.error.generic.title')}</p>}
            </div>
          )}
        </section>

        {data.requirements && (
          <section className="mt-8">
            <h2 className="font-display text-xl text-ink">{t('jobs.detail.requirements')}</h2>
            <JobText text={data.requirements} />
          </section>
        )}

        {data.skills.length > 0 && (
          <section className="mt-8">
            <h2 className="font-display text-xl text-ink">{t('jobs.detail.skills')}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {data.skills.map((skill) => (
                <li key={skill} className="rounded-full border border-rule px-3 py-1 text-sm text-ink/80">{skill}</li>
              ))}
            </ul>
          </section>
        )}

        {data.organizationDescription && (
          <section className="mt-8">
            <h2 className="font-display text-xl text-ink">{t('jobs.detail.employer')}</h2>
            <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-ink/75">{data.organizationDescription}</p>
          </section>
        )}

        <aside className="mt-10 flex gap-3 rounded-xl border border-amber-300/30 bg-amber-300/[0.05] p-4 text-sm text-amber-900">
          <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            {t('jobs.detail.safety')}{' '}
            <Link to="/contact" className="underline underline-offset-4 hover:text-ink">{t('jobs.detail.report')}</Link>
          </p>
        </aside>
      </article>
      {/* In the body, because the page's entrance animation would otherwise pin it to the page, not the screen. */}
      {actionsPassed && barAction && createPortal(
        <div className="fixed inset-x-0 bottom-[calc(3.875rem+max(1.25rem,0.75rem+env(safe-area-inset-bottom)))] z-40 border-t border-rule bg-paper px-4 py-3 sm:hidden">
          {barAction}
        </div>,
        document.body,
      )}
    </PageShell>
  );
}
