// WP-0701 Be found: one vetted person's profile, as a verified employer sees it.
// Contact details arrive from the server only after the person accepts (PDR-0021).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ExternalLink, Loader2, Mail, MapPin, Phone } from 'lucide-react';
import { CheckedSeal } from '@/components/brand/CheckedSeal';
import { CertificateSeen } from '@/components/profile/CertificateSeen';
import { trpc } from '@/providers/trpc';
import { PersonPhoto } from '@/components/profile/PersonPhoto';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  PageShell,
  StateMessage,
  errorMessage,
  fieldClass,
  formatMoney,
  label,
  primaryButton,
  secondaryButton,
} from '@/components/jobs/jobUi';

const heading = 'font-display text-xl text-ink';

function SelfDeclared() {
  return (
    <span className="rounded-full border border-dashed border-ink/30 px-2 py-0.5 text-xs text-ink/65" title={t('talent.entry.selfDeclared.hint')}>
      {t('talent.entry.selfDeclared')}
    </span>
  );
}

function ContactDialog({ open, onClose, talentId, name, returnFocusTo }: { open: boolean; onClose: () => void; talentId: string; name: string; returnFocusTo: React.RefObject<HTMLHeadingElement | null> }) {
  const utils = trpc.useUtils();
  const mine = trpc.jobs.listMine.useQuery(undefined, { enabled: open });
  const [message, setMessage] = useState('');
  const [jobId, setJobId] = useState('');
  const request = trpc.talent.requestContact.useMutation({
    onSuccess: () => {
      utils.talent.getForEmployer.invalidate({ id: talentId });
      onClose();
    },
  });
  const openJobs = (mine.data ?? []).filter((job) => job.status === 'open');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    request.mutate({ talentId, message: message.trim(), jobId: jobId || undefined });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto border-rule bg-[#FFFFFF] text-ink"
        onCloseAutoFocus={(event) => {
          // The trigger may be gone once the request is sent; land on the panel.
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('talent.contact.dialog.title', { name })}</DialogTitle>
          <DialogDescription className="text-ink/65">{t('talent.contact.dialog.body')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div>
            <label htmlFor="cr-message" className="block text-sm font-medium">{t('talent.contact.dialog.message')}</label>
            <p id="cr-hint" className="mt-1 text-xs text-ink/65">{t('talent.contact.dialog.hint')}</p>
            <textarea id="cr-message" aria-describedby="cr-hint" required minLength={20} maxLength={1000} rows={5} className={`${fieldClass} mt-2`} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          {openJobs.length > 0 && (
            <div>
              <label htmlFor="cr-job" className="block text-sm font-medium">{t('talent.contact.dialog.job')}</label>
              <select id="cr-job" className={`${fieldClass} mt-2`} value={jobId} onChange={(e) => setJobId(e.target.value)}>
                <option value="">{t('talent.contact.dialog.noJob')}</option>
                {openJobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
              </select>
            </div>
          )}
          {request.isError && (
            <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{errorMessage(request.error)}</p>
          )}
          <button type="submit" className={`${primaryButton} w-full`} disabled={request.isPending || message.trim().length < 20}>
            {request.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {t('talent.contact.dialog.send')}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function TalentProfile() {
  const { id = '' } = useParams();
  const { isAuthenticated, user, isLoading: authLoading } = useAuth();
  const isUuid = /^[0-9a-f-]{36}$/i.test(id);
  const utils = trpc.useUtils();
  const profile = trpc.talent.getForEmployer.useQuery({ id }, { enabled: isUuid && isAuthenticated, retry: false });
  const withdraw = trpc.talent.withdrawContactRequest.useMutation({ onSuccess: () => utils.talent.getForEmployer.invalidate({ id }) });
  const [dialogOpen, setDialogOpen] = useState(false);
  const contactHeading = useRef<HTMLHeadingElement>(null);
  const isAdmin = user?.role === 'admin';

  const data = profile.data;
  useEffect(() => {
    if (!data) return;
    const previous = document.title;
    document.title = `${data.name} · Levav`;
    return () => { document.title = previous; };
  }, [data]);

  const back = (
    <Link to="/talent" className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-ink/65 hover:text-ink">
      <ArrowLeft size={16} aria-hidden="true" /> {t('talent.view.back')}
    </Link>
  );

  if (authLoading || (isAuthenticated && isUuid && profile.isLoading)) {
    return (
      <PageShell narrow>
        <div className="flex justify-center py-24" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
          <span className="sr-only">{t('global.state.loading')}</span>
        </div>
      </PageShell>
    );
  }
  if (!isAuthenticated || profile.error?.data?.code === 'FORBIDDEN') {
    return (
      <PageShell narrow>
        {back}
        <StateMessage
          title={t('talent.gate.signin.title')}
          body={t('talent.gate.noorg.body')}
          action={<Link to={isAuthenticated ? '/talent' : '/auth'} className={primaryButton}>{isAuthenticated ? t('talent.view.back') : t('talent.gate.signin.action')}</Link>}
        />
      </PageShell>
    );
  }
  if (!isUuid || !data) {
    return (
      <PageShell narrow>
        {back}
        <StateMessage
          title={profile.isError && profile.error.data?.code !== 'NOT_FOUND' ? errorMessage(profile.error) : t('talent.view.notfound.title')}
          body={t('talent.view.notfound.body')}
        />
      </PageShell>
    );
  }

  const request = data.contactRequest;
  const contactPanel = (() => {
    if (data.contact) {
      return (
        <div className="space-y-2">
          {data.contact.phone && (
            <a href={`tel:${data.contact.phone.replace(/\s/g, '')}`} className={`${primaryButton} w-full`}>
              <Phone size={16} aria-hidden="true" /> {t('talent.view.contact.call')} {data.contact.phone}
            </a>
          )}
          <a href={`mailto:${data.contact.email}`} className={`${secondaryButton} w-full break-all`}>
            <Mail size={16} aria-hidden="true" /> {data.contact.email}
          </a>
        </div>
      );
    }
    if (isAdmin) return null;
    if (request?.status === 'pending') {
      return (
        <>
          <p className="text-sm text-ink/75">{t('talent.view.contact.pending')}</p>
          {withdraw.isError && <p role="alert" className="mt-2 text-sm text-red-800">{errorMessage(withdraw.error)}</p>}
          <button type="button" className={`${secondaryButton} mt-3 w-full`} disabled={withdraw.isPending} onClick={() => withdraw.mutate({ id: request.id })}>
            {t('talent.view.contact.withdraw')}
          </button>
        </>
      );
    }
    return (
      <>
        <p className="text-sm text-ink/75">
          {request?.status === 'declined' ? t('talent.view.contact.declined', { name: data.name }) : t('talent.view.contact.locked', { name: data.name })}
        </p>
        <button type="button" className={`${primaryButton} mt-3 w-full`} onClick={() => setDialogOpen(true)}>
          {t('talent.view.contact.request')}
        </button>
      </>
    );
  })();

  return (
    <PageShell narrow>
      {back}
      <header className="border-b border-rule pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <PersonPhoto name={data.name} photoUrl={data.photoUrl} size="lg" />
          <h1 className="min-w-0 max-w-full break-words font-display text-3xl text-ink sm:text-4xl">{data.name}</h1>
          {data.vetted && (
            <span className="inline-flex items-center gap-2 font-semibold text-[#0E5A47]">
              <CheckedSeal size={36} /> {t('talent.view.vetted')}
            </span>
          )}
          {data.appliedToYou && <span className="rounded-full bg-[#A8541F]/[0.08] px-3 py-1 text-xs text-[#8A4316]">{t('talent.view.appliedToYou')}</span>}
        </div>
        {data.headline && <p className="mt-2 text-lg text-ink/80">{data.headline}</p>}
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink/65">
          <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden="true" />{[data.town, data.province].filter(Boolean).join(', ')}</span>
          {data.availability && <span>{label('talent.availability', data.availability)}</span>}
          {data.seniority && <span>{label('jobs.seniority', data.seniority)}</span>}
          {data.expectedPayMin != null && <span>{t('talent.card.pay', { amount: formatMoney(data.expectedPayMin) })}</span>}
        </p>
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_280px]">
        <div className="space-y-10">
          {data.bio && (
            <section aria-labelledby="tp-about">
              <h2 id="tp-about" className={heading}>{t('talent.view.about')}</h2>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-ink/80">{data.bio}</p>
            </section>
          )}
          {(data.skills ?? []).length > 0 && (
            <section aria-labelledby="tp-skills">
              <h2 id="tp-skills" className={heading}>{t('talent.view.skills')}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {(data.skills ?? []).map((skill) => <li key={skill} className="rounded-full border border-rule px-3 py-1 text-sm text-ink/80">{skill}</li>)}
              </ul>
              <p className="mt-2 text-xs text-ink/65">{t('talent.entry.selfDeclared.hint')}</p>
            </section>
          )}
          {data.experience.length > 0 && (
            <section aria-labelledby="tp-exp">
              <h2 id="tp-exp" className={heading}>{t('talent.edit.section.experience')}</h2>
              <ol className="mt-4 space-y-5 border-l border-rule pl-5">
                {data.experience.map((item) => (
                  <li key={item.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-ink">{item.title}</p>
                      {item.selfDeclared && <SelfDeclared />}
                    </div>
                    <p className="text-sm text-ink/75">{item.organisationName} · {item.startYear}–{item.isCurrent ? t('talent.entry.present') : (item.endYear ?? '')}</p>
                    {item.description && <p className="mt-2 whitespace-pre-line text-sm text-ink/75">{item.description}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}
          {data.education.length > 0 && (
            <section aria-labelledby="tp-edu">
              <h2 id="tp-edu" className={heading}>{t('talent.edit.section.education')}</h2>
              <ul className="mt-4 space-y-4">
                {data.education.map((item) => (
                  <li key={item.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-ink">{item.qualification}{item.fieldOfStudy ? `, ${item.fieldOfStudy}` : ''}</p>
                      {item.certificateSeenAt ? <CertificateSeen /> : item.selfDeclared && <SelfDeclared />}
                    </div>
                    <p className="text-sm text-ink/75">{item.institution}{item.endYear ? ` · ${item.endYear}` : ''}</p>
                    {item.certificateSeenAt && <p className="mt-1 text-sm text-ink/75">{t('cert.seen.hint')}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(data.languages ?? []).length > 0 && (
            <section aria-labelledby="tp-lang">
              <h2 id="tp-lang" className={heading}>{t('talent.view.languages')}</h2>
              <p className="mt-3 text-ink/80">{(data.languages ?? []).join(' · ')}</p>
            </section>
          )}
        </div>

        <aside className="h-fit rounded-2xl border border-rule bg-ink/[0.02] p-5 lg:sticky lg:top-28" aria-labelledby="tp-contact">
          <h2 id="tp-contact" ref={contactHeading} tabIndex={-1} className={`${heading} focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]`}>{t('talent.view.contact.title')}</h2>
          <div className="mt-3">{contactPanel}</div>
          <Link to={`/talent/${data.id}/cv`} className={`${secondaryButton} mt-3 w-full`}>{t('cv.employer.print')}</Link>
          {data.cvLink && (
            <a href={data.cvLink} target="_blank" rel="noopener noreferrer nofollow" className={`${secondaryButton} mt-3 w-full`}>
              {t('talent.view.cv')} <ExternalLink size={14} aria-hidden="true" />
            </a>
          )}
        </aside>
      </div>

      <ContactDialog open={dialogOpen} onClose={() => setDialogOpen(false)} talentId={data.id} name={data.name} returnFocusTo={contactHeading} />
    </PageShell>
  );
}
