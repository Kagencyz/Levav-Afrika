// WP-0704: a printable CV of a person an employer is allowed to see.
// Uses the same server gate as the profile view: contact details appear only if
// getForEmployer released them (PDR-0021 §4).
import { Link, useParams } from 'react-router';
import { ArrowLeft, Download, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { CvDocument, PrintPortal, printAs, type CvData } from '@/components/cv/CvDocument';
import { PageShell, StateMessage, primaryButton } from '@/components/jobs/jobUi';

export default function EmployerCv() {
  const { id = '' } = useParams();
  const { isAuthenticated, isLoading } = useAuth();
  const valid = /^[0-9a-f-]{36}$/i.test(id);
  const profile = trpc.talent.getForEmployer.useQuery({ id }, { enabled: valid && isAuthenticated, retry: false });

  const back = (
    <Link to={`/talent/${id}`} className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-ink/65 hover:text-ink">
      <ArrowLeft size={16} aria-hidden="true" /> {t('cv.employer.back')}
    </Link>
  );

  if (isLoading || (isAuthenticated && valid && profile.isLoading)) {
    return (
      <PageShell narrow>
        <div className="flex justify-center py-24" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
          <span className="sr-only">{t('global.state.loading')}</span>
        </div>
      </PageShell>
    );
  }
  const p = profile.data;
  if (!isAuthenticated || !valid || !p) {
    return (
      <PageShell narrow>
        {back}
        <StateMessage heading title={t('talent.view.notfound.title')} body={t('talent.view.notfound.body')} />
      </PageShell>
    );
  }

  const data: CvData = {
    name: p.name,
    headline: p.headline,
    location: [...new Set([p.town, p.province].filter(Boolean))].join(', ') || null,
    phone: p.contact?.phone ?? null,
    email: p.contact?.email ?? null,
    summary: p.bio,
    skills: p.skills ?? [],
    languages: (p.languages as string[] | null) ?? [],
    experience: p.experience,
    education: p.education,
  };
  const footer = t('cv.employer.footer', { name: p.name });

  return (
    <PageShell narrow>
      {back}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl text-ink">{p.name}</h1>
        <button type="button" className={primaryButton} onClick={() => printAs(`${p.name} CV`)}>
          <Download size={16} aria-hidden="true" /> {t('cv.employer.print')}
        </button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-rule bg-[#FFFFFF] p-6 sm:p-10">
        <CvDocument data={data} template="classic" footer={footer} />
      </div>
      <PrintPortal>
        <CvDocument data={data} template="classic" footer={footer} />
      </PrintPortal>
    </PageShell>
  );
}
