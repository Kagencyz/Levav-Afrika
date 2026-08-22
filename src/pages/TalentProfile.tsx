import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, ExternalLink, MapPin, Pencil, ShieldCheck } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export function profileAbout(profile: { about?: string | null; bio?: string | null }) {
  return profile.about ?? profile.bio ?? null;
}

function Section({ title, empty, children }: { title: string; empty: string; children?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p className="mt-2 inline-flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
        {t('profile.item.selfdeclared.notice')}
      </p>
      <div className="mt-5 space-y-4">{children ?? <p className="text-sm text-muted-foreground">{empty}</p>}</div>
    </section>
  );
}

function Item({ title, subtitle, body, featured }: { title: string; subtitle?: string | null; body?: string | null; featured?: boolean }) {
  return (
    <article className="rounded-xl border border-border bg-background/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h3 className="break-words font-medium text-foreground">{title}</h3>{subtitle && <p className="mt-1 break-words text-sm text-muted-foreground">{subtitle}</p>}</div>
        {featured && <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{t('profile.item.featured')}</span>}
      </div>
      {body && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{body}</p>}
      <p className="mt-3 text-xs font-medium text-muted-foreground">{t('profile.evidence.selfdeclared')}</p>
    </article>
  );
}

export default function TalentProfile() {
  const { id = '' } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const validId = UUID_RE.test(id);
  const [previewAsPublic, setPreviewAsPublic] = useState(false);
  const profile = trpc.talent.getById.useQuery({ id, previewAsPublic }, { enabled: validId });
  const own = trpc.talent.getOwnProfile.useQuery(undefined, { enabled: isAuthenticated });

  const isOwner = own.data?.id === id;

  if (!validId || (!profile.isLoading && !profile.data && !(previewAsPublic && isOwner))) {
    return <main className="mx-auto min-h-[70vh] max-w-3xl px-4 py-20 text-center"><h1 className="text-3xl font-semibold text-foreground">{t('notfound.title')}</h1><p className="mt-3 text-muted-foreground">{t('notfound.body')}</p><Link className="mt-8 inline-flex rounded-xl bg-primary px-5 py-3 font-medium text-primary-foreground" to="/talent">{t('notfound.action.home')}</Link></main>;
  }
  if (profile.isLoading || own.isLoading) return <main className="mx-auto min-h-[70vh] max-w-5xl animate-pulse px-4 py-12"><div className="h-64 rounded-2xl bg-muted" /></main>;

  if (!profile.data && previewAsPublic && isOwner) {
    return <main className="mx-auto min-h-[70vh] max-w-3xl px-4 py-14 text-center"><p className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm text-foreground">{t('profile.preview.banner')}</p><h1 className="mt-12 text-3xl font-semibold">{t('profile.empty.title')}</h1><p className="mt-3 text-muted-foreground">{t('visibility.default.notice')}</p><button type="button" onClick={() => setPreviewAsPublic(false)} className="mt-8 min-h-11 rounded-xl bg-primary px-5 font-semibold text-primary-foreground">{t('profile.empty.action')}</button></main>;
  }
  if (!profile.data) return null;

  const person = profile.data;
  const role = person.selfDescribedTitle ?? person.headline;
  const about = profileAbout(person);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/talent" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />{t('profile.navigation.talent')}</Link>
          {isOwner && <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setPreviewAsPublic((value) => !value)} className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-medium">{previewAsPublic ? t('profile.empty.action') : t('profile.preview.action')}</button><Link to="/profile/create" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium"><Pencil className="h-4 w-4" />{t('profile.empty.action')}</Link></div>}
        </div>
        {previewAsPublic ? <p className="mt-4 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm text-foreground">{t('profile.preview.banner')}</p> : null}
        <header className="mt-6 overflow-hidden rounded-3xl border border-border bg-card">
          <div className="relative h-28 bg-gradient-to-r from-primary/30 via-violet-500/20 to-transparent sm:h-44">{person.coverImageUrl ? <img src={person.coverImageUrl} srcSet={person.coverImageSources.map((source) => `${source.url} ${source.width}w`).join(', ')} sizes="100vw" alt="" width={1600} height={900} onError={(event) => { event.currentTarget.style.display = 'none'; }} className="absolute inset-0 h-full w-full object-cover" /> : null}</div>
          <div className="px-5 pb-6 sm:px-8"><div className="-mt-10 flex min-w-0 flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-end"><div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-card bg-primary text-2xl font-bold text-primary-foreground sm:h-24 sm:w-24">{initials(person.name)}{person.photoUrl ? <img src={person.photoUrl} srcSet={person.photoSources.map((source) => `${source.url} ${source.width}w`).join(', ')} sizes="96px" alt="" width={768} height={768} onError={(event) => { event.currentTarget.style.display = 'none'; }} className="absolute inset-0 h-full w-full object-cover" /> : null}</div><div className="min-w-0 flex-1 pb-1"><h1 className="break-words text-3xl font-semibold sm:text-4xl">{person.name}</h1>{person.headline && <p className="mt-1 break-words text-base text-muted-foreground">{person.headline}</p>}<div className="mt-2 flex min-w-0 flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">{role && <span className="break-words">{role}</span>}{person.location && <span className="inline-flex min-w-0 items-center gap-1 break-all"><MapPin className="h-4 w-4 shrink-0" />{person.location}</span>}</div><p className="mt-3 inline-flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />{t('profile.evidence.selfdeclared')}</p></div></div>
            {about && <p className="mt-6 max-w-3xl whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{about}</p>}
            {!!person.skills.length && <div className="mt-5 flex min-w-0 flex-wrap gap-2">{person.skills.map((skill) => <span key={skill} className="max-w-full break-all rounded-full border border-border bg-background px-3 py-1 text-xs">{skill}</span>)}</div>}
          </div>
        </header>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Section title={t('profile.section.experience')} empty={t('profile.experience.empty')}>{person.experience.length ? person.experience.map((item, index) => <Item key={`${item.title}-${index}`} title={item.title} subtitle={item.organisation} body={item.description} featured={item.featured} />) : undefined}</Section>
          <Section title={t('profile.section.education')} empty={t('profile.education.empty')}>{person.education.length ? person.education.map((item, index) => <Item key={`${item.qualification}-${index}`} title={item.qualification} subtitle={item.institution} body={item.fieldOfStudy} featured={item.featured} />) : undefined}</Section>
          <Section title={t('profile.section.projects')} empty={t('profile.projects.empty')}>{person.projects.length ? person.projects.map((item, index) => <Item key={`${item.title}-${index}`} title={item.title} body={item.description} featured={item.featured} />) : undefined}</Section>
          <Section title={t('profile.section.certifications')} empty={t('profile.certifications.empty')}>{person.certifications.length ? person.certifications.map((item, index) => <Item key={`${item.name}-${index}`} title={item.name} subtitle={item.issuer} featured={item.featured} />) : undefined}</Section>
          <Section title={t('profile.section.links')} empty={t('profile.links.empty')}>{person.links.length ? person.links.map((item, index) => <a key={`${item.url}-${index}`} href={item.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border p-4 text-sm font-medium hover:border-primary"><span className="min-w-0 break-all">{item.label}</span><ExternalLink className="h-4 w-4 shrink-0" /></a>) : undefined}</Section>
          {isOwner && <aside className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground sm:p-6">{t('profile.wri.private')}</aside>}
        </div>
      </div>
    </main>
  );
}
