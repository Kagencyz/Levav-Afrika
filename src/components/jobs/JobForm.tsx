import { useState, type FormEvent, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { t } from '@/copy';
import {
  EMPLOYMENT_TYPES,
  JOB_CATEGORIES,
  SALARY_PERIODS,
  SENIORITIES,
  WORK_MODES,
  ZAMBIA_PROVINCES,
} from '@api/lib/jobsCatalog';
import { errorMessage, fieldClass, label, primaryButton } from './jobUi';

type Category = (typeof JOB_CATEGORIES)[number];
type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
type WorkMode = (typeof WORK_MODES)[number];
type Seniority = (typeof SENIORITIES)[number];
type Province = (typeof ZAMBIA_PROVINCES)[number];
type SalaryPeriod = (typeof SALARY_PERIODS)[number];
type ApplyMethod = 'levav' | 'external_url' | 'email';

export interface JobFormInitial {
  title?: string;
  description?: string;
  requirements?: string | null;
  skills?: string[];
  category?: string;
  employmentType?: string;
  workMode?: string;
  seniority?: string;
  province?: string | null;
  city?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryPeriod?: string | null;
  applyMethod?: string;
  applyUrl?: string | null;
  applyEmail?: string | null;
  closesAt?: Date | string | null;
  /** Curated listings only (e.g. a draft from the job scout, PDR-0028). */
  employerName?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
}

export interface JobPayload {
  title: string;
  description: string;
  requirements?: string;
  skills: string[];
  category: Category;
  employmentType: EmploymentType;
  workMode: WorkMode;
  seniority: Seniority;
  province?: Province;
  city?: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryPeriod?: SalaryPeriod;
  applyMethod: ApplyMethod;
  applyUrl?: string;
  applyEmail?: string;
  closesAt?: Date;
}

export interface CuratedExtras {
  employerName: string;
  sourceName: string;
  sourceUrl: string;
}

function Field({ id, label: text, hint, optional, children }: {
  id: string;
  label: string;
  hint?: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {text}
        {optional && <span className="ml-2 font-normal text-ink/65">{t('jobs.form.optional')}</span>}
      </label>
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-ink/65">{hint}</p>}
      <div className="mt-2">{children}</div>
    </div>
  );
}

function toDateInput(value: Date | string | null | undefined) {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
}

export function JobForm({
  mode,
  initial = {},
  submitLabel,
  pending,
  error,
  onSubmit,
}: {
  mode: 'employer' | 'curated';
  initial?: JobFormInitial;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (payload: JobPayload, extras: { noFeeAttestation: boolean } & Partial<CuratedExtras>) => void;
}) {
  const [values, setValues] = useState({
    title: initial.title ?? '',
    description: initial.description ?? '',
    requirements: initial.requirements ?? '',
    skills: (initial.skills ?? []).join(', '),
    category: initial.category ?? '',
    employmentType: initial.employmentType ?? 'full_time',
    workMode: initial.workMode ?? 'on_site',
    seniority: initial.seniority ?? 'mid',
    province: initial.province ?? '',
    city: initial.city ?? '',
    salaryMin: initial.salaryMin?.toString() ?? '',
    salaryMax: initial.salaryMax?.toString() ?? '',
    salaryPeriod: initial.salaryPeriod ?? 'month',
    applyMethod: initial.applyMethod ?? (mode === 'employer' ? 'levav' : 'external_url'),
    applyUrl: initial.applyUrl ?? '',
    applyEmail: initial.applyEmail ?? '',
    closesAt: toDateInput(initial.closesAt),
    employerName: initial.employerName ?? '',
    sourceName: initial.sourceName ?? '',
    sourceUrl: initial.sourceUrl ?? '',
    noFee: false,
  });

  const set = (key: keyof typeof values) => (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    const target = event.target as HTMLInputElement;
    setValues((current) => ({ ...current, [key]: target.type === 'checkbox' ? target.checked : target.value }));
  };

  const applyMethods: ApplyMethod[] = mode === 'employer' ? ['levav', 'external_url', 'email'] : ['external_url', 'email'];

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const salaryMin = values.salaryMin ? Number(values.salaryMin) : undefined;
    const salaryMax = values.salaryMax ? Number(values.salaryMax) : undefined;
    const hasSalary = salaryMin !== undefined || salaryMax !== undefined;
    onSubmit(
      {
        title: values.title.trim(),
        description: values.description.trim(),
        requirements: values.requirements.trim() || undefined,
        skills: values.skills.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20),
        category: values.category as Category,
        employmentType: values.employmentType as EmploymentType,
        workMode: values.workMode as WorkMode,
        seniority: values.seniority as Seniority,
        province: (values.province || undefined) as Province | undefined,
        city: values.city.trim() || undefined,
        salaryMin,
        salaryMax,
        salaryPeriod: hasSalary ? (values.salaryPeriod as SalaryPeriod) : undefined,
        applyMethod: values.applyMethod as ApplyMethod,
        applyUrl: values.applyMethod === 'external_url' ? values.applyUrl.trim() : undefined,
        applyEmail: values.applyMethod === 'email' ? values.applyEmail.trim() : undefined,
        closesAt: values.closesAt ? new Date(`${values.closesAt}T23:59:59`) : undefined,
      },
      {
        noFeeAttestation: values.noFee,
        employerName: values.employerName.trim(),
        sourceName: values.sourceName.trim(),
        sourceUrl: values.sourceUrl.trim(),
      },
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {mode === 'curated' && (
        <div className="grid gap-6 sm:grid-cols-2">
          <Field id="jf-employer" label={t('jobs.form.employerName')}>
            <input id="jf-employer" required minLength={2} maxLength={255} className={fieldClass} value={values.employerName} onChange={set('employerName')} />
          </Field>
          <Field id="jf-source-name" label={t('jobs.form.sourceName')}>
            <input id="jf-source-name" required minLength={2} maxLength={255} className={fieldClass} value={values.sourceName} onChange={set('sourceName')} />
          </Field>
          <div className="sm:col-span-2">
            <Field id="jf-source-url" label={t('jobs.form.sourceUrl')}>
              <input id="jf-source-url" type="url" required className={fieldClass} value={values.sourceUrl} onChange={set('sourceUrl')} placeholder="https://" />
            </Field>
          </div>
        </div>
      )}

      <Field id="jf-title" label={t('jobs.form.jobTitle')}>
        <input id="jf-title" required minLength={3} maxLength={200} className={fieldClass} value={values.title} onChange={set('title')} />
      </Field>

      <Field id="jf-description" label={t('jobs.form.description')} hint={t('jobs.form.description.hint')}>
        <textarea id="jf-description" required minLength={80} maxLength={12000} rows={8} aria-describedby="jf-description-hint" className={`${fieldClass} resize-y`} value={values.description} onChange={set('description')} />
      </Field>

      <Field id="jf-requirements" label={t('jobs.form.requirements')} hint={t('openToAll.formHint')} optional>
        <textarea id="jf-requirements" aria-describedby="jf-requirements-hint" maxLength={8000} rows={5} className={`${fieldClass} resize-y`} value={values.requirements} onChange={set('requirements')} />
      </Field>

      <Field id="jf-skills" label={t('jobs.form.skills')} hint={t('jobs.form.skills.hint')} optional>
        <input id="jf-skills" aria-describedby="jf-skills-hint" className={fieldClass} value={values.skills} onChange={set('skills')} />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field id="jf-category" label={t('jobs.form.category')}>
          <select id="jf-category" required className={fieldClass} value={values.category} onChange={set('category')}>
            <option value="">{t('jobs.form.select')}</option>
            {JOB_CATEGORIES.map((c) => <option key={c} value={c}>{label('jobs.category', c)}</option>)}
          </select>
        </Field>
        <Field id="jf-type" label={t('jobs.form.type')}>
          <select id="jf-type" className={fieldClass} value={values.employmentType} onChange={set('employmentType')}>
            {EMPLOYMENT_TYPES.map((v) => <option key={v} value={v}>{label('jobs.type', v)}</option>)}
          </select>
        </Field>
        <Field id="jf-mode" label={t('jobs.form.workMode')}>
          <select id="jf-mode" className={fieldClass} value={values.workMode} onChange={set('workMode')}>
            {WORK_MODES.map((v) => <option key={v} value={v}>{label('jobs.workMode', v)}</option>)}
          </select>
        </Field>
        <Field id="jf-level" label={t('jobs.form.seniority')}>
          <select id="jf-level" className={fieldClass} value={values.seniority} onChange={set('seniority')}>
            {SENIORITIES.map((v) => <option key={v} value={v}>{label('jobs.seniority', v)}</option>)}
          </select>
        </Field>
        <Field id="jf-province" label={t('jobs.form.province')} optional>
          <select id="jf-province" className={fieldClass} value={values.province} onChange={set('province')}>
            <option value="">{t('jobs.form.select')}</option>
            {ZAMBIA_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>
        <Field id="jf-city" label={t('jobs.form.city')} optional>
          <input id="jf-city" maxLength={120} className={fieldClass} value={values.city} onChange={set('city')} />
        </Field>
      </div>

      <fieldset className="rounded-2xl border border-rule p-4">
        <legend className="px-1 text-sm text-ink/65">{t('jobs.form.salary.hint')}</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="jf-min" label={t('jobs.form.salaryMin')}>
            <input id="jf-min" type="number" inputMode="numeric" min={0} className={fieldClass} value={values.salaryMin} onChange={set('salaryMin')} />
          </Field>
          <Field id="jf-max" label={t('jobs.form.salaryMax')}>
            <input id="jf-max" type="number" inputMode="numeric" min={0} className={fieldClass} value={values.salaryMax} onChange={set('salaryMax')} />
          </Field>
          <Field id="jf-period" label={t('jobs.form.salaryPeriod')}>
            <select id="jf-period" className={fieldClass} value={values.salaryPeriod} onChange={set('salaryPeriod')}>
              {SALARY_PERIODS.map((p) => <option key={p} value={p}>{label('jobs.period', p)}</option>)}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-ink">{t('jobs.form.applyMethod')}</legend>
        <div className="mt-2 grid gap-2">
          {applyMethods.map((method) => (
            <label key={method} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-rule px-4 py-2 text-sm text-ink/80 has-[:checked]:border-[#A8541F]">
              <input
                type="radio"
                name="applyMethod"
                value={method}
                checked={values.applyMethod === method}
                onChange={set('applyMethod')}
                className="accent-[#A8541F]"
              />
              {t(`jobs.form.applyMethod.${method}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {values.applyMethod === 'external_url' && (
        <Field id="jf-apply-url" label={t('jobs.form.applyUrl')}>
          <input id="jf-apply-url" type="url" required className={fieldClass} value={values.applyUrl} onChange={set('applyUrl')} placeholder="https://" />
        </Field>
      )}
      {values.applyMethod === 'email' && (
        <Field id="jf-apply-email" label={t('jobs.form.applyEmail')}>
          <input id="jf-apply-email" type="email" required className={fieldClass} value={values.applyEmail} onChange={set('applyEmail')} />
        </Field>
      )}

      <Field id="jf-closes" label={t('jobs.form.closesAt')} optional>
        <input id="jf-closes" type="date" className={fieldClass} value={values.closesAt} onChange={set('closesAt')} min={toDateInput(new Date())} />
      </Field>

      {mode === 'employer' && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-rule p-4 text-sm text-ink/80">
          <input type="checkbox" required checked={values.noFee} onChange={set('noFee')} className="mt-0.5 h-5 w-5 accent-[#A8541F]" />
          {t('jobs.form.noFee')}
        </label>
      )}

      {Boolean(error) && (
        <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">
          {errorMessage(error)}
        </p>
      )}

      <button type="submit" className={`${primaryButton} w-full sm:w-auto`} disabled={pending}>
        {pending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
        {submitLabel}
      </button>
    </form>
  );
}
