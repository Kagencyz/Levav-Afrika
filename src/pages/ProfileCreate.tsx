import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ExternalLink, Loader2, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { t } from '@/copy';
import { useOwnTalentProfile } from '@/hooks/useOwnTalentProfile';
import { trpc } from '@/providers/trpc';
import { ProfileImageUploader } from '@/components/profile/ProfileImageUploader';
import { ProfileSectionsEditor, type ProfileItemVisibility } from '@/components/profile/ProfileSectionsEditor';

type FormState = {
  name: string;
  headline: string;
  about: string;
  location: string;
  ownTitle: string;
  careerRoleId: string | null;
  skills: string;
  profileVisibility: ProfileItemVisibility;
  basicsVisibility: ProfileItemVisibility;
};

const emptyForm: FormState = {
  name: '',
  headline: '',
  about: '',
  location: '',
  ownTitle: '',
  careerRoleId: null,
  skills: '',
  profileVisibility: 'private',
  basicsVisibility: 'private',
};

const fieldClass = 'min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

function VisibilitySelect({ id, value, onChange }: { id: string; value: ProfileItemVisibility; onChange: (value: ProfileItemVisibility) => void }) {
  return (
    <select id={id} value={value} onChange={(event) => onChange(event.target.value as ProfileItemVisibility)} className={fieldClass}>
      <option value="private">{t('visibility.private')}</option>
      <option value="signed_in">{t('visibility.members')}</option>
      <option value="public">{t('visibility.public')}</option>
    </select>
  );
}

export default function ProfileCreate() {
  const { profile, isLoading, isError, retry, save, isSaving } = useOwnTalentProfile();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [resolvedTitle, setResolvedTitle] = useState('');
  const resolution = trpc.taxonomy.resolveTitle.useQuery(
    { title: resolvedTitle },
    { enabled: resolvedTitle.trim().length > 0 },
  );

  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name ?? '',
      headline: profile.headline ?? '',
      about: profile.about ?? profile.bio ?? '',
      location: profile.location ?? '',
      ownTitle: profile.selfDescribedTitle ?? '',
      careerRoleId: profile.careerRoleId ?? null,
      skills: (profile.skills ?? []).join(', '),
      profileVisibility: profile.profileVisibility,
      basicsVisibility: profile.basicsVisibility,
    });
  }, [profile]);

  useEffect(() => {
    const timer = window.setTimeout(() => setResolvedTitle(form.ownTitle), 450);
    return () => window.clearTimeout(timer);
  }, [form.ownTitle]);

  const skills = useMemo(() => Array.from(new Set(
    form.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
  )).slice(0, 30), [form.skills]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || !form.about.trim() || !form.location.trim() || !form.ownTitle.trim()) {
      toast.error(t('global.error.generic.body'));
      return;
    }
    try {
      await save({
        name: form.name.trim(),
        bio: form.about.trim(),
        headline: form.headline.trim() || form.ownTitle.trim(),
        about: form.about.trim(),
        location: form.location.trim(),
        selfDescribedTitle: form.ownTitle,
        careerRoleId: form.careerRoleId,
        skills,
        profileVisibility: form.profileVisibility,
        basicsVisibility: form.basicsVisibility,
      });
      toast.success(t('global.state.saved'));
      if (profile?.profileVisibility !== form.profileVisibility) {
        toast.success(form.profileVisibility === 'public' ? t('visibility.changed.public') : form.profileVisibility === 'private' ? t('visibility.changed.private') : t('visibility.changed.members'));
      }
      if (profile?.basicsVisibility !== form.basicsVisibility) {
        toast.success(form.basicsVisibility === 'public' ? t('visibility.changed.public') : form.basicsVisibility === 'private' ? t('visibility.changed.private') : t('visibility.changed.members'));
      }
    } catch {
      toast.error(t('global.error.generic.body'));
    }
  };

  if (isLoading) {
    return <main className="mx-auto min-h-[70vh] max-w-4xl animate-pulse px-4 py-10"><div className="h-96 rounded-3xl bg-muted" /></main>;
  }
  if (isError) {
    return <main className="mx-auto min-h-[70vh] max-w-xl px-4 py-20 text-center"><h1 className="text-2xl font-semibold">{t('global.error.generic.title')}</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">{t('global.error.generic.body')}</p><button type="button" onClick={() => void retry()} className="mt-7 min-h-11 rounded-xl bg-primary px-5 font-semibold text-primary-foreground">{t('global.action.retry')}</button></main>;
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to={profile ? `/talent/${profile.id}` : '/dashboard'} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden />{t('profile.navigation.back')}
          </Link>
          {profile ? (
            <Link to={`/talent/${profile.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:border-primary">
              {t('profile.preview.action')}<ExternalLink className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
        </div>

        <header className="mt-6">
          <h1 className="text-3xl font-semibold sm:text-4xl">{profile ? t('profile.edit.title') : t('profile.empty.title')}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{t('profile.empty.body')}</p>
          <p className="mt-2 inline-flex items-start gap-2 text-xs leading-5 text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('profile.item.selfdeclared.notice')}
          </p>
        </header>

        <form onSubmit={submit} className="mt-8 rounded-3xl border border-border bg-card p-4 sm:p-7">
          <div className="grid min-w-0 gap-5 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor="profile-name" className="text-sm font-medium">{t('profile.field.name')}</label>
              <input id="profile-name" required maxLength={255} autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={fieldClass} />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="profile-location" className="text-sm font-medium">{t('profile.field.location')}</label>
              <input id="profile-location" required maxLength={255} autoComplete="address-level2" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} className={fieldClass} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <label htmlFor="profile-title" className="text-sm font-medium">{t('profile.field.own_title')}</label>
              <input id="profile-title" required maxLength={180} value={form.ownTitle} onChange={(event) => setForm({ ...form, ownTitle: event.target.value, careerRoleId: null })} className={fieldClass} />
              {resolution.data?.candidates.length ? (
                <div className="flex flex-wrap gap-2 pt-1" aria-label={t('profile.role.suggestions')}>
                  {resolution.data.candidates.map((candidate) => (
                    <button key={candidate.id} type="button" onClick={() => setForm({ ...form, careerRoleId: candidate.id })} className={`rounded-full border px-3 py-1.5 text-xs ${form.careerRoleId === candidate.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>
                      {candidate.name}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <label htmlFor="profile-headline" className="text-sm font-medium">{t('profile.field.headline')}</label>
              <input id="profile-headline" maxLength={180} value={form.headline} onChange={(event) => setForm({ ...form, headline: event.target.value })} className={fieldClass} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <label htmlFor="profile-about" className="text-sm font-medium">{t('profile.field.about')}</label>
              <textarea id="profile-about" required maxLength={5000} rows={6} value={form.about} onChange={(event) => setForm({ ...form, about: event.target.value })} className={fieldClass} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <label htmlFor="profile-skills" className="text-sm font-medium">{t('profile.field.skills')}</label>
              <input id="profile-skills" value={form.skills} onChange={(event) => setForm({ ...form, skills: event.target.value })} className={fieldClass} />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="profile-visibility" className="text-sm font-medium">{t('profile.visibility.whole')}</label>
              <VisibilitySelect id="profile-visibility" value={form.profileVisibility} onChange={(profileVisibility) => setForm({ ...form, profileVisibility })} />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="basics-visibility" className="text-sm font-medium">{t('profile.visibility.basics')}</label>
              <VisibilitySelect id="basics-visibility" value={form.basicsVisibility} onChange={(basicsVisibility) => setForm({ ...form, basicsVisibility })} />
            </div>
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">{t('visibility.default.notice')}</p>
          <button type="submit" disabled={isSaving} className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Save className="mr-2 h-4 w-4" aria-hidden />}
            {isSaving ? t('global.state.saving') : t('global.action.save')}
          </button>
        </form>

        {profile ? (
          <div className="mt-6 space-y-6">
            <ProfileImageUploader photoUrl={profile.photoUrl} coverImageUrl={profile.coverImageUrl} photoSources={profile.photoSources} coverImageSources={profile.coverImageSources} />
            <div className="rounded-3xl border border-border bg-card p-4 sm:p-7"><ProfileSectionsEditor /></div>
          </div>
        ) : null}
      </div>
    </main>
  );
}
