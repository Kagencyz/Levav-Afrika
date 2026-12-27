// WP-0701 Be found: the member's own talent profile, vetting and contact requests.
// Everything here is read from and written to the server; nothing in localStorage.
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { Link } from 'react-router';
import { BadgeCheck, Clock, Loader2, Plus, X } from 'lucide-react';
import { CheckedSeal } from '@/components/brand/CheckedSeal';
import { CertificateSeen } from '@/components/profile/CertificateSeen';
import { CertificateUpload } from '@/components/profile/CertificateUpload';
import { trpc } from '@/providers/trpc';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { PhotoUpload } from '@/components/profile/PhotoUpload';
import { useAuth } from '@/hooks/useAuth';
import { t, type CopyKey } from '@/copy';
import { SENIORITIES, ZAMBIA_PROVINCES } from '@api/lib/jobsCatalog';
import { TALENT_AVAILABILITY, TALENT_LANGUAGES } from '@api/lib/talentCatalog';
import {
  PageShell,
  StateMessage,
  errorMessage,
  fieldClass,
  formatDate,
  label,
  primaryButton,
  secondaryButton,
} from '@/components/jobs/jobUi';
import { CvImport, type CvDraft } from '@/components/profile/CvImport';

type Province = (typeof ZAMBIA_PROVINCES)[number];
type Seniority = (typeof SENIORITIES)[number];
type Availability = (typeof TALENT_AVAILABILITY)[number];
type Language = (typeof TALENT_LANGUAGES)[number];

const sectionTitle = 'font-display text-2xl text-ink';
const hint = 'mt-1 text-xs text-ink/65';
const fieldLabel = 'block text-sm font-medium text-ink';
const alert = 'rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800';

function Spinner() {
  return (
    <div className="flex justify-center py-20" role="status">
      <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
      <span className="sr-only">{t('global.state.loading')}</span>
    </div>
  );
}

function missingItems(message: string): string | null {
  if (!message.startsWith('INCOMPLETE:')) return null;
  const parts = message.slice('INCOMPLETE:'.length).split(',').filter(Boolean);
  const items = parts.map((p) => t(`talent.vetting.missing.${p}` as CopyKey));
  return t('talent.vetting.missing', { items: items.join(', ') });
}

// ───────── Vetting status ─────────

function VettingPanel({ status, note, openToEmployers }: { status: string; note: string | null; openToEmployers: boolean }) {
  const utils = trpc.useUtils();
  const submit = trpc.talent.submitForVetting.useMutation({ onSuccess: () => utils.talent.getOwnProfile.invalidate() });
  const submitError = submit.error ? (missingItems(submit.error.message) ?? errorMessage(submit.error)) : null;

  if (status === 'vetted') {
    return (
      <section className="rounded-2xl border border-[#0E5A47]/30 bg-[#0E5A47]/[0.05] p-5" aria-labelledby="vet-title">
        <p id="vet-title" className="flex items-center gap-3 font-display text-xl font-semibold text-[#0E5A47]">
          <CheckedSeal size={48} /> {t('talent.vetting.vetted.title')}
        </p>
        <p className="mt-1 text-sm text-ink/75">{openToEmployers ? t('talent.vetting.vetted.body') : t('talent.vetting.vetted.hidden')}</p>
      </section>
    );
  }
  if (status === 'pending') {
    return (
      <section className="rounded-2xl border border-rule bg-ink/[0.03] p-5" aria-labelledby="vet-title">
        <p id="vet-title" className="flex items-center gap-2 font-display text-lg text-ink">
          <Clock size={20} aria-hidden="true" /> {t('talent.vetting.pending.title')}
        </p>
        <p className="mt-1 text-sm text-ink/75">{t('talent.vetting.pending.body')}</p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border border-[#A8541F]/30 bg-[#A8541F]/[0.04] p-5" aria-labelledby="vet-title">
      <p id="vet-title" className="font-display text-lg text-ink">
        {status === 'rejected' ? t('talent.vetting.rejected.title') : t('talent.vetting.draft.title')}
      </p>
      <p className="mt-1 text-sm text-ink/75">
        {status === 'rejected' ? t('talent.vetting.rejected.body') : t('talent.vetting.draft.body')}
      </p>
      {status === 'rejected' && note && <p className="mt-2 text-sm text-ink/75">{t('talent.vetting.rejected.note', { note })}</p>}
      {submit.isError && isAgeRequired(submit.error) ? <AgeConfirmation onConfirmed={() => submit.reset()} /> : submitError && <p role="alert" className={`${alert} mt-3`}>{submitError}</p>}
      <button type="button" className={`${primaryButton} mt-4`} disabled={submit.isPending} onClick={() => submit.mutate()}>
        {submit.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
        {t('talent.vetting.submit')}
      </button>
    </section>
  );
}

// ───────── Basics ─────────

interface Basics {
  name: string;
  headline: string;
  bio: string;
  province: Province | '';
  town: string;
  seniority: Seniority | '';
  skills: string[];
  languages: Language[];
  availability: Availability;
  expectedPayMin: string;
  cvLink: string;
  phone: string;
  openToEmployers: boolean;
}

type OwnProfile = NonNullable<inferRouterOutputs<AppRouter>['talent']['getOwnProfile']>;

function fromProfile(profile: OwnProfile | null | undefined, fallbackName: string): Basics {
  return {
    name: profile?.name ?? fallbackName,
    headline: profile?.headline ?? '',
    bio: profile?.bio ?? '',
    province: (profile?.province as Province | null) ?? '',
    town: profile?.town ?? '',
    seniority: (profile?.seniority as Seniority | null) ?? '',
    skills: profile?.skills ?? [],
    languages: (profile?.languages as Language[] | null) ?? ['English'],
    availability: (profile?.availability as Availability | null) ?? 'now',
    expectedPayMin: profile?.expectedPayMin != null ? String(profile.expectedPayMin) : '',
    cvLink: profile?.cvLink ?? '',
    phone: profile?.phone ?? '',
    openToEmployers: profile?.openToEmployers ?? true,
  };
}

function SkillsInput({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const skill = draft.trim().slice(0, 60);
    if (skill && !value.some((s) => s.toLowerCase() === skill.toLowerCase()) && value.length < 30) onChange([...value, skill]);
    setDraft('');
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add();
    }
  };
  return (
    <div>
      <label htmlFor="pf-skills" className={fieldLabel}>{t('talent.field.skills')}</label>
      <p id="pf-skills-hint" className={hint}>{t('talent.field.skills.hint')}</p>
      {value.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {value.map((skill) => (
            <li key={skill} className="inline-flex items-center gap-1 rounded-full border border-rule bg-ink/[0.04] py-1 pl-3 pr-1 text-sm text-ink">
              {skill}
              <button
                type="button"
                className="-my-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink/65 hover:bg-ink/[0.08] hover:text-ink"
                aria-label={t('talent.field.skills.remove', { skill })}
                onClick={() => onChange(value.filter((s) => s !== skill))}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex gap-2">
        <input id="pf-skills" aria-describedby="pf-skills-hint" className={fieldClass} value={draft} maxLength={60} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} />
        <button type="button" className={secondaryButton} onClick={add}>
          <Plus size={16} aria-hidden="true" /> {t('talent.field.skills.add')}
        </button>
      </div>
    </div>
  );
}

function BasicsForm({ profile, fallbackName, fallbackHeadline, suggestion }: {
  profile: OwnProfile | null;
  fallbackName: string;
  /** The job title they confirmed in Levav 28, offered in the form for them to check and save (PDR-0016). */
  fallbackHeadline: string;
  suggestion: { draft: CvDraft; nonce: number } | null;
}) {
  const utils = trpc.useUtils();
  const [form, setForm] = useState<Basics>(() => {
    const initial = fromProfile(profile, fallbackName);
    return profile ? initial : { ...initial, headline: fallbackHeadline };
  });
  const [appliedNonce, setAppliedNonce] = useState<number | null>(null);

  // A CV draft fills only what is still empty; the member reviews and saves (PDR-0016).
  useEffect(() => {
    if (!suggestion || suggestion.nonce === appliedNonce) return;
    const d = suggestion.draft;
    setForm((f) => ({
      ...f,
      headline: f.headline.trim() ? f.headline : d.headline ?? '',
      bio: f.bio.trim() ? f.bio : d.summary ?? '',
      province: f.province || d.province || '',
      town: f.town.trim() ? f.town : d.town ?? '',
      seniority: f.seniority || d.seniority || '',
      skills: f.skills.length ? f.skills : d.skills.slice(0, 30),
      // Before the first save the form's English is a default, not a choice; after it, it is the member's.
      languages: d.languages.length && (profile ? !profile.languages?.length : f.languages.length <= 1 && f.languages[0] === 'English')
        ? d.languages
        : f.languages,
    }));
    setAppliedNonce(suggestion.nonce);
  }, [suggestion, appliedNonce, profile]);
  const save = trpc.talent.saveOwnProfile.useMutation({
    onSuccess: () => {
      void utils.talent.getOwnProfile.invalidate();
      void utils.levav28.current.invalidate();
      // A new talent profile makes the pledge due (PDR-0032).
      void utils.pledge.status.invalidate();
    },
  });
  const set = <K extends keyof Basics>(key: K, value: Basics[K]) => {
    if (save.isSuccess) save.reset();
    setForm((f) => ({ ...f, [key]: value }));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.province) return;
    const pay = form.expectedPayMin.trim() ? Number(form.expectedPayMin) : undefined;
    save.mutate({
      name: form.name.trim(),
      headline: form.headline.trim(),
      bio: form.bio.trim() || undefined,
      province: form.province,
      town: form.town.trim() || undefined,
      seniority: form.seniority || undefined,
      skills: form.skills,
      languages: form.languages,
      availability: form.availability,
      expectedPayMin: pay !== undefined && Number.isFinite(pay) ? Math.round(pay) : undefined,
      cvLink: form.cvLink.trim() || undefined,
      phone: form.phone.trim() || undefined,
      openToEmployers: form.openToEmployers,
    });
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6" aria-labelledby="basics-title" noValidate={false}>
      <h2 id="basics-title" className={sectionTitle}>{t('talent.edit.section.basics')}</h2>
      {appliedNonce !== null && !save.isSuccess && (
        <p role="status" className="rounded-xl border border-malachite/30 bg-malachite/[0.06] px-4 py-3 text-sm text-ink">{t('cvImport.basics.applied')}</p>
      )}
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="pf-name" className={fieldLabel}>{t('talent.field.name')}</label>
          <input id="pf-name" required minLength={2} maxLength={255} autoComplete="name" className={`${fieldClass} mt-2`} value={form.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pf-headline" className={fieldLabel}>{t('talent.field.headline')}</label>
          <p id="pf-headline-hint" className={hint}>{t('talent.field.headline.hint')}</p>
          <input id="pf-headline" aria-describedby="pf-headline-hint" required minLength={3} maxLength={160} className={`${fieldClass} mt-2`} value={form.headline} onChange={(e) => set('headline', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pf-bio" className={fieldLabel}>{t('talent.field.bio')}</label>
          <p id="pf-bio-hint" className={hint}>{t('talent.field.bio.hint')}</p>
          <textarea id="pf-bio" aria-describedby="pf-bio-hint" rows={4} maxLength={4000} className={`${fieldClass} mt-2`} value={form.bio} onChange={(e) => set('bio', e.target.value)} />
        </div>
        <div>
          <label htmlFor="pf-province" className={fieldLabel}>{t('talent.field.province')}</label>
          <select id="pf-province" required className={`${fieldClass} mt-2`} value={form.province} onChange={(e) => set('province', e.target.value as Province)}>
            <option value="" disabled>{t('talent.field.province')}</option>
            {ZAMBIA_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pf-town" className={fieldLabel}>{t('talent.field.town')}</label>
          <input id="pf-town" maxLength={120} autoComplete="address-level2" className={`${fieldClass} mt-2`} value={form.town} onChange={(e) => set('town', e.target.value)} />
        </div>
        <div>
          <label htmlFor="pf-seniority" className={fieldLabel}>{t('talent.field.seniority')}</label>
          <select id="pf-seniority" className={`${fieldClass} mt-2`} value={form.seniority} onChange={(e) => set('seniority', e.target.value as Seniority | '')}>
            <option value="">{t('talent.field.seniority.none')}</option>
            {SENIORITIES.map((s) => <option key={s} value={s}>{label('jobs.seniority', s)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pf-availability" className={fieldLabel}>{t('talent.field.availability')}</label>
          <select id="pf-availability" className={`${fieldClass} mt-2`} value={form.availability} onChange={(e) => set('availability', e.target.value as Availability)}>
            {TALENT_AVAILABILITY.map((a) => <option key={a} value={a}>{label('talent.availability', a)}</option>)}
          </select>
        </div>
      </div>

      <SkillsInput value={form.skills} onChange={(skills) => set('skills', skills)} />

      <fieldset>
        <legend className={fieldLabel}>{t('talent.field.languages')}</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {TALENT_LANGUAGES.map((lang) => {
            const checked = form.languages.includes(lang);
            return (
              <label key={lang} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-rule px-4 text-sm text-ink has-[:checked]:border-[#A8541F] has-[:checked]:bg-[#A8541F]/[0.06] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#A8541F]">
                <input
                  type="checkbox"
                  className="accent-[#A8541F]"
                  checked={checked}
                  onChange={() => set('languages', checked ? form.languages.filter((l) => l !== lang) : [...form.languages, lang])}
                />
                {lang}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="pf-phone" className={fieldLabel}>{t('talent.field.phone')}</label>
          <p id="pf-phone-hint" className={hint}>{t('talent.field.phone.hint')}</p>
          <input id="pf-phone" aria-describedby="pf-phone-hint" type="tel" inputMode="tel" autoComplete="tel" placeholder="+260 97 1234567" className={`${fieldClass} mt-2`} value={form.phone} onChange={(e) => set('phone', e.target.value)} />
        </div>
        <div>
          <label htmlFor="pf-pay" className={fieldLabel}>{t('talent.field.pay')}</label>
          <p id="pf-pay-hint" className={hint}>{t('talent.field.pay.hint')}</p>
          <input id="pf-pay" aria-describedby="pf-pay-hint" type="number" inputMode="numeric" min={0} step={100} className={`${fieldClass} mt-2`} value={form.expectedPayMin} onChange={(e) => set('expectedPayMin', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pf-cv" className={fieldLabel}>{t('talent.field.cv')}</label>
          <p id="pf-cv-hint" className={hint}>{t('talent.field.cv.hint')}</p>
          <input id="pf-cv" aria-describedby="pf-cv-hint" type="url" inputMode="url" placeholder="https://" className={`${fieldClass} mt-2`} value={form.cvLink} onChange={(e) => set('cvLink', e.target.value)} />
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-rule p-4">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-[#A8541F]" checked={form.openToEmployers} onChange={(e) => set('openToEmployers', e.target.checked)} />
        <span>
          <span className="block text-sm font-medium text-ink">{t('talent.field.open')}</span>
          <span className={hint}>{t('talent.field.open.hint')}</span>
        </span>
      </label>

      {save.isError && (isAgeRequired(save.error) ? <AgeConfirmation onConfirmed={() => save.reset()} /> : <p role="alert" className={alert}>{errorMessage(save.error)}</p>)}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={primaryButton} disabled={save.isPending}>
          {save.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {t('talent.edit.save')}
        </button>
        {save.isSuccess && <p role="status" className="text-sm text-[#0E5A47]">{t('talent.edit.saved')}</p>}
      </div>
    </form>
  );
}

// ───────── Experience and education ─────────

function SelfDeclared() {
  return (
    <span className="rounded-full border border-dashed border-ink/30 px-2 py-0.5 text-xs text-ink/65" title={t('talent.entry.selfDeclared.hint')}>
      {t('talent.entry.selfDeclared')}
    </span>
  );
}

const thisYear = new Date().getFullYear();
const yearInput = `${fieldClass} mt-2`;

function Suggestions<T>({ items, describe, onReview, onSkip }: {
  items: T[];
  describe: (item: T) => { title: string; detail: string; needsYear?: boolean };
  onReview: (index: number) => void;
  onSkip: (index: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-2xl border border-dashed border-copper/40 p-4">
      <p className="text-sm font-medium text-ink">{t('cvImport.suggestions.title')}</p>
      <p className="mt-1 text-xs text-ink/65">{t('cvImport.suggestions.body')}</p>
      <ul className="mt-3 grid gap-2">
        {items.map((item, index) => {
          const d = describe(item);
          return (
            <li key={`${d.title}-${index}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ink/[0.03] px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{d.title}</p>
                <p className="truncate text-xs text-ink/65">{d.detail}{d.needsYear ? ` · ${t('cvImport.suggestions.missingYear')}` : ''}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className={secondaryButton} onClick={() => onReview(index)}>{t('cvImport.suggestions.review')}</button>
                <button type="button" className="min-h-11 px-2 text-sm text-ink/65 underline-offset-4 hover:underline" onClick={() => onSkip(index)}>{t('cvImport.suggestions.dismiss')}</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ExperienceSection({ items, suggestions, onConsume }: {
  items: OwnProfile['experience'];
  suggestions: CvDraft['experience'];
  onConsume: (index: number) => void;
}) {
  const utils = trpc.useUtils();
  const refresh = () => Promise.all([utils.talent.getOwnProfile.invalidate(), utils.levav28.current.invalidate()]);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const empty = { title: '', organisationName: '', startYear: '', endYear: '', isCurrent: false, description: '' };
  const [form, setForm] = useState(empty);
  const [fromSuggestion, setFromSuggestion] = useState<number | null>(null);
  const save = trpc.talent.saveExperience.useMutation({
    onSuccess: () => {
      refresh();
      setEditing(null);
      if (fromSuggestion !== null) onConsume(fromSuggestion);
      setFromSuggestion(null);
    },
  });
  const review = (index: number) => {
    const s = suggestions[index];
    if (!s) return;
    save.reset();
    setForm({
      title: s.title,
      organisationName: s.organisationName,
      startYear: s.startYear ? String(s.startYear) : '',
      endYear: s.endYear ? String(s.endYear) : '',
      isCurrent: s.isCurrent,
      description: s.description ?? '',
    });
    setFromSuggestion(index);
    setEditing('new');
  };
  const archive = trpc.talent.archiveExperience.useMutation({ onSuccess: refresh });

  const open = (item?: OwnProfile['experience'][number]) => {
    save.reset();
    setFromSuggestion(null);
    setForm(item ? {
      title: item.title,
      organisationName: item.organisationName,
      startYear: String(item.startYear),
      endYear: item.endYear ? String(item.endYear) : '',
      isCurrent: item.isCurrent,
      description: item.description ?? '',
    } : empty);
    setEditing(item?.id ?? 'new');
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({
      id: editing && editing !== 'new' ? editing : undefined,
      title: form.title.trim(),
      organisationName: form.organisationName.trim(),
      startYear: Number(form.startYear),
      endYear: form.isCurrent || !form.endYear ? undefined : Number(form.endYear),
      isCurrent: form.isCurrent,
      description: form.description.trim() || undefined,
    });
  };

  return (
    <section aria-labelledby="exp-title" className="space-y-4">
      <h2 id="exp-title" className={sectionTitle}>{t('talent.edit.section.experience')}</h2>
      <ul className="grid gap-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-2xl border border-rule p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-ink">{item.title}</p>
                <p className="text-sm text-ink/75">{item.organisationName} · {item.startYear}–{item.isCurrent ? t('talent.entry.present') : (item.endYear ?? '')}</p>
              </div>
              {item.selfDeclared && <SelfDeclared />}
            </div>
            {item.description && <p className="mt-2 whitespace-pre-line text-sm text-ink/75">{item.description}</p>}
            <div className="mt-3 flex gap-2">
              <button type="button" className={secondaryButton} onClick={() => open(item)}>{t('talent.entry.edit')}</button>
              <button type="button" className={secondaryButton} disabled={archive.isPending} onClick={() => archive.mutate({ id: item.id })}>{t('talent.entry.remove')}</button>
            </div>
          </li>
        ))}
      </ul>
      {!editing && (
        <Suggestions
          items={suggestions}
          describe={(s) => ({ title: s.title, detail: `${s.organisationName}${s.startYear ? ` · ${s.startYear}–${s.isCurrent ? t('talent.entry.present') : (s.endYear ?? '')}` : ''}`, needsYear: !s.startYear })}
          onReview={review}
          onSkip={onConsume}
        />
      )}
      {editing ? (
        <form onSubmit={onSubmit} className="grid gap-4 rounded-2xl border border-[#A8541F]/30 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="ex-title" className={fieldLabel}>{t('talent.exp.title')}</label>
            <input id="ex-title" required minLength={2} maxLength={160} className={`${fieldClass} mt-2`} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="ex-org" className={fieldLabel}>{t('talent.exp.org')}</label>
            <input id="ex-org" required minLength={2} maxLength={200} className={`${fieldClass} mt-2`} value={form.organisationName} onChange={(e) => setForm({ ...form, organisationName: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ex-start" className={fieldLabel}>{t('talent.exp.start')}</label>
            <input id="ex-start" required type="number" inputMode="numeric" min={1950} max={thisYear} className={yearInput} value={form.startYear} onChange={(e) => setForm({ ...form, startYear: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ex-end" className={fieldLabel}>{t('talent.exp.end')}</label>
            <input id="ex-end" type="number" inputMode="numeric" min={1950} max={thisYear} disabled={form.isCurrent} className={yearInput} value={form.isCurrent ? '' : form.endYear} onChange={(e) => setForm({ ...form, endYear: e.target.value })} />
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm text-ink sm:col-span-2">
            <input type="checkbox" className="h-5 w-5 accent-[#A8541F]" checked={form.isCurrent} onChange={(e) => setForm({ ...form, isCurrent: e.target.checked })} />
            {t('talent.exp.current')}
          </label>
          <div className="sm:col-span-2">
            <label htmlFor="ex-desc" className={fieldLabel}>{t('talent.exp.description')}</label>
            <textarea id="ex-desc" rows={3} maxLength={2000} className={`${fieldClass} mt-2`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          {save.isError && (isAgeRequired(save.error) ? <div className="sm:col-span-2"><AgeConfirmation onConfirmed={() => save.reset()} /></div> : <p role="alert" className={`${alert} sm:col-span-2`}>{errorMessage(save.error)}</p>)}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className={primaryButton} disabled={save.isPending}>{t('talent.entry.save')}</button>
            <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>{t('talent.entry.cancel')}</button>
          </div>
        </form>
      ) : (
        <button type="button" className={secondaryButton} onClick={() => open()}>
          <Plus size={16} aria-hidden="true" /> {t('talent.exp.add')}
        </button>
      )}
    </section>
  );
}

function EducationSection({ items, suggestions, onConsume }: {
  items: OwnProfile['education'];
  suggestions: CvDraft['education'];
  onConsume: (index: number) => void;
}) {
  const utils = trpc.useUtils();
  const refresh = () => { void utils.certificates.mine.invalidate(); return utils.talent.getOwnProfile.invalidate(); };
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const empty = { institution: '', qualification: '', fieldOfStudy: '', startYear: '', endYear: '' };
  const [form, setForm] = useState(empty);
  const [fromSuggestion, setFromSuggestion] = useState<number | null>(null);
  const save = trpc.talent.saveEducation.useMutation({
    onSuccess: () => {
      refresh();
      setEditing(null);
      if (fromSuggestion !== null) onConsume(fromSuggestion);
      setFromSuggestion(null);
    },
  });
  const review = (index: number) => {
    const s = suggestions[index];
    if (!s) return;
    save.reset();
    setForm({
      institution: s.institution,
      qualification: s.qualification,
      fieldOfStudy: s.fieldOfStudy ?? '',
      startYear: s.startYear ? String(s.startYear) : '',
      endYear: s.endYear ? String(s.endYear) : '',
    });
    setFromSuggestion(index);
    setEditing('new');
  };
  const archive = trpc.talent.archiveEducation.useMutation({ onSuccess: refresh });

  const open = (item?: OwnProfile['education'][number]) => {
    save.reset();
    setFromSuggestion(null);
    setForm(item ? {
      institution: item.institution,
      qualification: item.qualification,
      fieldOfStudy: item.fieldOfStudy ?? '',
      startYear: item.startYear ? String(item.startYear) : '',
      endYear: item.endYear ? String(item.endYear) : '',
    } : empty);
    setEditing(item?.id ?? 'new');
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({
      id: editing && editing !== 'new' ? editing : undefined,
      institution: form.institution.trim(),
      qualification: form.qualification.trim(),
      fieldOfStudy: form.fieldOfStudy.trim() || undefined,
      startYear: form.startYear ? Number(form.startYear) : undefined,
      endYear: form.endYear ? Number(form.endYear) : undefined,
    });
  };

  return (
    <section aria-labelledby="edu-title" className="space-y-4">
      <h2 id="edu-title" className={sectionTitle}>{t('talent.edit.section.education')}</h2>
      <ul className="grid gap-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-2xl border border-rule p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-ink">{item.qualification}{item.fieldOfStudy ? `, ${item.fieldOfStudy}` : ''}</p>
                <p className="text-sm text-ink/75">{item.institution}{item.endYear ? ` · ${item.endYear}` : ''}</p>
              </div>
              {item.certificateSeenAt ? <CertificateSeen /> : item.selfDeclared && <SelfDeclared />}
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" className={secondaryButton} onClick={() => open(item)}>{t('talent.entry.edit')}</button>
              <button type="button" className={secondaryButton} disabled={archive.isPending} onClick={() => archive.mutate({ id: item.id })}>{t('talent.entry.remove')}</button>
            </div>
            <CertificateUpload educationId={item.id} title={item.qualification} />
          </li>
        ))}
      </ul>
      {!editing && (
        <Suggestions
          items={suggestions}
          describe={(e) => ({ title: `${e.qualification}${e.fieldOfStudy ? `, ${e.fieldOfStudy}` : ''}`, detail: `${e.institution}${e.endYear ? ` · ${e.endYear}` : ''}` })}
          onReview={review}
          onSkip={onConsume}
        />
      )}
      {editing ? (
        <form onSubmit={onSubmit} className="grid gap-4 rounded-2xl border border-[#A8541F]/30 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="ed-inst" className={fieldLabel}>{t('talent.edu.institution')}</label>
            <input id="ed-inst" required minLength={2} maxLength={200} className={`${fieldClass} mt-2`} value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ed-qual" className={fieldLabel}>{t('talent.edu.qualification')}</label>
            <input id="ed-qual" required minLength={2} maxLength={200} className={`${fieldClass} mt-2`} value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ed-field" className={fieldLabel}>{t('talent.edu.field')}</label>
            <input id="ed-field" maxLength={160} className={`${fieldClass} mt-2`} value={form.fieldOfStudy} onChange={(e) => setForm({ ...form, fieldOfStudy: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ed-start" className={fieldLabel}>{t('talent.exp.start')}</label>
            <input id="ed-start" type="number" inputMode="numeric" min={1950} max={thisYear + 6} className={yearInput} value={form.startYear} onChange={(e) => setForm({ ...form, startYear: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ed-end" className={fieldLabel}>{t('talent.exp.end')}</label>
            <input id="ed-end" type="number" inputMode="numeric" min={1950} max={thisYear + 6} className={yearInput} value={form.endYear} onChange={(e) => setForm({ ...form, endYear: e.target.value })} />
          </div>
          {save.isError && (isAgeRequired(save.error) ? <div className="sm:col-span-2"><AgeConfirmation onConfirmed={() => save.reset()} /></div> : <p role="alert" className={`${alert} sm:col-span-2`}>{errorMessage(save.error)}</p>)}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className={primaryButton} disabled={save.isPending}>{t('talent.entry.save')}</button>
            <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>{t('talent.entry.cancel')}</button>
          </div>
        </form>
      ) : (
        <button type="button" className={secondaryButton} onClick={() => open()}>
          <Plus size={16} aria-hidden="true" /> {t('talent.edu.add')}
        </button>
      )}
    </section>
  );
}

// ───────── Contact requests ─────────

function RequestsSection() {
  const utils = trpc.useUtils();
  const requests = trpc.talent.incomingContactRequests.useQuery();
  const respond = trpc.talent.respondToContactRequest.useMutation({ onSuccess: () => utils.talent.incomingContactRequests.invalidate() });

  // Links to /profile/create#requests (dashboard, footer, menu) land here once it renders.
  useEffect(() => {
    if (window.location.hash === '#requests') {
      document.getElementById('requests')?.scrollIntoView({ block: 'start' });
    }
  }, [requests.isSuccess]);

  return (
    <section id="requests" aria-labelledby="req-title" className="space-y-4">
      <h2 id="req-title" className={sectionTitle}>{t('talent.edit.section.requests')}</h2>
      {respond.isError && (isAgeRequired(respond.error) ? <AgeConfirmation onConfirmed={() => respond.reset()} /> : <p role="alert" className={alert}>{errorMessage(respond.error)}</p>)}
      {requests.data?.length === 0 && <p className="text-sm text-ink/65">{t('talent.requests.empty')}</p>}
      <ul className="grid gap-3">
        {requests.data?.map((req) => (
          <li key={req.id} className="rounded-2xl border border-rule p-5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-lg text-ink">{req.organizationName}</p>
              {req.organizationVerified && (
                <span className="inline-flex items-center gap-1 text-xs text-[#0E5A47]">
                  <BadgeCheck size={14} aria-hidden="true" /> {t('talent.requests.verified')}
                </span>
              )}
            </div>
            <p className="text-xs text-ink/65">{formatDate(req.createdAt)}</p>
            {req.jobTitle && req.jobId && (
              <p className="mt-1 text-sm text-ink/75">
                <Link to={`/jobs/${req.jobId}`} className="underline decoration-rule underline-offset-4 hover:text-ink">{t('talent.requests.forJob', { title: req.jobTitle })}</Link>
              </p>
            )}
            <p className="mt-3 whitespace-pre-line text-sm text-ink/80">{req.message}</p>
            {req.status === 'pending' ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className={primaryButton} disabled={respond.isPending} onClick={() => respond.mutate({ id: req.id, accept: true })}>{t('talent.requests.accept')}</button>
                <button type="button" className={secondaryButton} disabled={respond.isPending} onClick={() => respond.mutate({ id: req.id, accept: false })}>{t('talent.requests.decline')}</button>
              </div>
            ) : (
              <p className="mt-4 text-sm text-ink/75">
                {req.status === 'accepted' && t('talent.requests.accepted', { org: req.organizationName })}
                {req.status === 'declined' && t('talent.requests.declined')}
                {req.status === 'withdrawn' && t('talent.requests.withdrawn')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ───────── Page ─────────

export default function ProfileCreate() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const profile = trpc.talent.getOwnProfile.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const practice = trpc.levav28.current.useQuery(undefined, { enabled: isAuthenticated, retry: false, refetchOnWindowFocus: false });
  const [cvSuggestion, setCvSuggestion] = useState<{ draft: CvDraft; nonce: number } | null>(null);
  const [expSuggestions, setExpSuggestions] = useState<CvDraft['experience']>([]);
  const [eduSuggestions, setEduSuggestions] = useState<CvDraft['education']>([]);
  const onDraft = (draft: CvDraft) => {
    setCvSuggestion({ draft, nonce: Date.now() });
    setExpSuggestions(draft.experience);
    setEduSuggestions(draft.education);
  };

  useEffect(() => {
    const previous = document.title;
    document.title = `${t('talent.edit.title')} · Levav`;
    return () => { document.title = previous; };
  }, []);

  if (authLoading) return <PageShell narrow><Spinner /></PageShell>;
  if (!isAuthenticated) {
    return (
      <PageShell narrow>
        <StateMessage
          title={t('talent.edit.signin.title')}
          body={t('talent.edit.subtitle')}
          action={<Link to="/auth" className={primaryButton}>{t('talent.edit.signin.action')}</Link>}
        />
      </PageShell>
    );
  }
  // Only before the first answer: a later refresh must not clear what someone is filling in.
  if (!profile.isFetched || !practice.isFetched) return <PageShell narrow><Spinner /></PageShell>;
  if (profile.isError) return <PageShell narrow><StateMessage title={errorMessage(profile.error)} /></PageShell>;

  const data = profile.data ?? null;
  const week = practice.data?.week;
  const confirmedTitle = week?.source === 'generated' && week.days.length > 0 ? week.roleTitle : '';

  return (
    <PageShell narrow>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('talent.edit.title')}</h1>
        {data && (
          <div className="flex flex-wrap gap-2">
            <Link to="/wri" className={secondaryButton}>{t('wri.entry')}</Link>
            <Link to="/cv" className={secondaryButton}>{t('cv.entry')}</Link>
          </div>
        )}
      </div>
      <p className="mt-2 max-w-2xl text-ink/75">{t('talent.edit.subtitle')}</p>

      <div className="mt-8 space-y-12">
        {data && <VettingPanel status={data.vettingStatus} note={data.vettingNote} openToEmployers={data.openToEmployers} />}
        <CvImport onDraft={onDraft} />
        <BasicsForm profile={data} fallbackName={user?.name ?? ''} fallbackHeadline={confirmedTitle} suggestion={cvSuggestion} />
        {data && practice.data?.aiAvailable && !week && (
          <section className="rounded-2xl border border-[#A8541F]/30 p-5" aria-labelledby="practice-offer">
            <h2 id="practice-offer" className="font-display text-lg text-ink">{t('practice.offer.title')}</h2>
            <p className="mt-1 text-sm text-ink/75">{t('practice.offer.body')}</p>
            <Link to="/levav28" className={`${primaryButton} mt-4`}>{t('practice.offer.action')}</Link>
          </section>
        )}
        {/* The photo belongs to the talent profile, so it appears once the profile exists. */}
        {data && <PhotoUpload />}
        {data ? (
          <>
            <ExperienceSection
              items={data.experience}
              suggestions={expSuggestions}
              onConsume={(index) => setExpSuggestions((list) => list.filter((_, i) => i !== index))}
            />
            <EducationSection
              items={data.education}
              suggestions={eduSuggestions}
              onConsume={(index) => setEduSuggestions((list) => list.filter((_, i) => i !== index))}
            />
            <RequestsSection />
          </>
        ) : (
          <p className="rounded-xl border border-dashed border-rule p-4 text-sm text-ink/65">{t('talent.edit.basicsFirst')}</p>
        )}
      </div>
    </PageShell>
  );
}
