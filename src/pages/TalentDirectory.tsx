import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { MapPin, Search, UserRound } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';

export default function TalentDirectory() {
  const [search, setSearch] = useState('');
  const { data, isLoading, error } = trpc.talent.list.useQuery({ limit: 100 });
  const profiles = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return data?.talents ?? [];
    return (data?.talents ?? []).filter((profile) => [
      profile.name,
      profile.headline,
      profile.selfDescribedTitle,
      profile.location,
      ...profile.skills,
    ].some((value) => value?.toLocaleLowerCase().includes(term)));
  }, [data, search]);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/60 px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-5xl text-center">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">{t('talent.directory.title')}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">{t('profile.item.selfdeclared.notice')}</p>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <label className="relative block">
          <span className="sr-only">{t('talent.directory.search.label')}</span>
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('talent.directory.search.placeholder')} className="min-h-12 w-full rounded-xl border border-border bg-card pl-12 pr-4 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
        </label>

        {isLoading ? <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((item) => <div key={item} className="h-56 animate-pulse rounded-2xl bg-muted" />)}</div> : null}
        {error ? <div className="mt-10 rounded-2xl border border-destructive/30 bg-destructive/5 p-6"><h2 className="font-semibold">{t('global.error.generic.title')}</h2><p className="mt-2 text-sm text-muted-foreground">{t('global.error.generic.body')}</p></div> : null}
        {!isLoading && !error && profiles.length === 0 ? <div className="mt-14 rounded-2xl border border-border bg-card p-8 text-center"><UserRound className="mx-auto h-10 w-10 text-muted-foreground" /><h2 className="mt-4 text-lg font-semibold">{t('talent.directory.empty.title')}</h2><p className="mt-2 text-sm text-muted-foreground">{t('talent.directory.empty.body')}</p></div> : null}

        {profiles.length > 0 ? <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{profiles.map((profile) => <Link key={profile.id} to={`/talent/${profile.id}`} className="group min-w-0 rounded-2xl border border-border bg-card p-5 transition hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><div className="flex min-w-0 items-start gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">{profile.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div><div className="min-w-0"><h2 className="break-words text-lg font-semibold group-hover:text-primary">{profile.name}</h2><p className="mt-1 break-words text-sm text-muted-foreground">{profile.headline ?? profile.selfDescribedTitle}</p></div></div>{profile.location ? <p className="mt-4 inline-flex min-w-0 items-center gap-2 break-all text-sm text-muted-foreground"><MapPin className="h-4 w-4 shrink-0" />{profile.location}</p> : null}{profile.about ?? profile.bio ? <p className="mt-4 line-clamp-3 break-words text-sm leading-6 text-muted-foreground">{profile.about ?? profile.bio}</p> : null}{profile.skills.length ? <div className="mt-4 flex min-w-0 flex-wrap gap-2">{profile.skills.slice(0, 5).map((skill) => <span key={skill} className="max-w-full break-all rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">{skill}</span>)}</div> : null}</Link>)}</div> : null}
      </section>
    </main>
  );
}
