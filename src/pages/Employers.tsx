import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { StableInput, StableTextarea, StableSelect } from '@/components/StableInputs';
import {
  ShieldCheck,
  ArrowRight,
  Clock,
  ChevronRight,
  ChevronLeft,
  BadgeCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { trpc } from '@/providers/trpc';
import { Photo } from '@/components/brand/Photo';
import { PICTURES } from '@/assets/people';
import { t, type CopyKey } from '@/copy';
import { CONTACT_EMAIL } from '@/lib/contact';

// ─── Industry & Size Options ───────────────────────────
const INDUSTRIES = [
  'Technology', 'Finance', 'Healthcare', 'Education', 'Manufacturing',
  'Agriculture', 'Energy', 'Retail', 'Media', 'Telecommunications',
  'Construction', 'Transportation', 'Hospitality', 'Consulting', 'Other',
];

const COMPANY_SIZES = [
  '1-10 employees', '11-50 employees', '51-200 employees',
  '201-500 employees', '501-1000 employees', '1000+ employees',
];

const COUNTRIES = [
  'Zambia', 'Nigeria', 'Kenya', 'Ghana', 'South Africa',
  'Rwanda', 'Uganda', 'Tanzania', 'Senegal', 'Egypt', 'Tunisia', 'Zimbabwe',
];

// ─── Form styles ───────────────────────────────────────
const inputClass = 'w-full min-h-12 rounded-xl border border-rule bg-white px-4 py-3 text-base text-ink placeholder:text-ink/65 focus:border-copper focus:outline-none focus:ring-2 focus:ring-copper/25';
const labelClass = 'mb-2 block text-sm font-medium text-ink';
const errorClass = 'mt-1.5 text-sm text-red-800';

// ─── Types ─────────────────────────────────────────────
interface EmployerForm {
  companyName: string;
  registrationNumber: string;
  industry: string;
  companySize: string;
  website: string;
  description: string;
  businessAddress: string;
  city: string;
  country: string;
  contactName: string;
  contactTitle: string;
  contactEmail: string;
  contactPhone: string;
}

const INITIAL_FORM: EmployerForm = {
  companyName: '', registrationNumber: '', industry: '', companySize: '',
  website: '', description: '', businessAddress: '', city: '', country: 'Zambia',
  contactName: '', contactTitle: '', contactEmail: '', contactPhone: '',
};


// ════════════════════════════════════════════════════════
// MAIN COMPONENT
// Marketing copy states only what Levav does today (PDR-0025). The earlier
// list of "verified employers" named real companies that were never on
// Levav, and promised WRI scores, AI matching and a verification timeline;
// all of it was removed.
// ════════════════════════════════════════════════════════
const shell = 'mx-auto w-full max-w-[1400px] px-5 sm:px-8';

export default function Employers() {
  const { isAuthenticated } = useAuth();
  const organizations = trpc.organization.listMine.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const organization = organizations.data?.[0];
  const registrationStatus = organization?.verificationStatus === 'in_review'
    ? 'pending'
    : organization?.verificationStatus;

  return (
    <div className="relative">
      <Hero />
      <Offer />
      <HowItWorks />
      {isAuthenticated ? (
        organizations.isLoading ? (
          <section className={`${shell} py-20 text-ink-muted`} role="status">{t('employers.loading')}</section>
        ) : organization && registrationStatus ? (
          <StatusView status={registrationStatus} organizationName={organization.name} />
        ) : (
          <RegistrationForm onSubmit={() => void organizations.refetch()} />
        )
      ) : (
        <CTALogin />
      )}
    </div>
  );
}

function Hero() {
  return (
    <section className={`${shell} grid grid-cols-1 gap-12 pb-12 pt-12 sm:pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-16`}>
      <div>
      <h1 className="font-display text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[0.98] tracking-[-0.04em] text-balance">
        {t('employers.title')}
      </h1>
      <p className="mt-8 max-w-xl text-lg leading-relaxed text-ink-muted sm:text-xl">{t('employers.body')}</p>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link to="/employer/jobs" className="btn-copper inline-flex items-center justify-center gap-2 px-8 py-3 text-base">
          {t('landing.cta.employer')}
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <Link
          to="/talent"
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-ink/25 px-8 text-base font-medium transition-colors hover:bg-ink/5"
        >
          {t('nav.browseTalent')}
        </Link>
      </div>
      </div>
      <div className="flow-frame aspect-square overflow-hidden rounded-[1.75rem]"><Photo picture={PICTURES.meeting} eager sizes="(min-width: 1024px) 520px, 92vw" /></div>
    </section>
  );
}

function Offer() {
  const points = [
    { title: t('employers.post.title'), body: t('employers.post.body') },
    { title: t('employers.applicants.title'), body: t('employers.applicants.body') },
    { title: t('employers.search.title'), body: t('employers.search.body') },
    { title: t('employers.quickwork.title'), body: t('employers.quickwork.body') },
  ];
  return (
    <section className={`${shell} pb-16 sm:pb-24`}>
      <ul className="flow-list grid border-b border-rule md:grid-cols-2 md:gap-x-12">
        {points.map((point, index) => (
          <li key={point.title} className="border-t border-rule py-7">
            <p className="label-mono text-ink-muted">{String(index + 1).padStart(2, '0')}</p>
            <h2 className="mt-3 font-display text-2xl font-medium tracking-[-0.03em] sm:text-3xl">{point.title}</h2>
            <p className="mt-3 max-w-md text-base leading-relaxed text-ink-muted">{point.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { title: t('employers.step1.title'), body: t('employers.step1.body') },
    { title: t('employers.step2.title'), body: t('employers.step2.body') },
    { title: t('employers.step3.title'), body: t('employers.step3.body') },
  ];
  return (
    <section className="bg-ink py-16 text-paper sm:py-24">
      <div className={shell}>
        <div className="border-t border-paper/80 pt-5">
          <p className="label-mono text-paper/65">{t('employers.steps.label')}</p>
          <h2 className="mt-6 max-w-3xl font-display text-[clamp(2.25rem,6vw,4.5rem)] font-semibold leading-[0.95] tracking-[-0.04em]">
            {t('employers.steps.title')}
          </h2>
        </div>
        <ol className="mt-12 grid gap-x-10 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="border-t border-paper/15 py-8">
              <p className="label-mono text-copper-light">{String(index + 1).padStart(2, '0')}</p>
              <h3 className="mt-3 font-display text-2xl font-medium tracking-[-0.03em]">{step.title}</h3>
              <p className="mt-3 max-w-sm text-base leading-relaxed text-paper/70">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function CTALogin() {
  return (
    <section className={`${shell} py-16 sm:py-24`}>
      <div className="border-t border-ink pt-8">
        <h2 className="font-display text-[clamp(2rem,5vw,3.5rem)] font-semibold leading-[0.95] tracking-[-0.04em]">
          {t('employers.cta.title')}
        </h2>
        <p className="mt-4 max-w-lg text-lg text-ink-muted">{t('employers.cta.body')}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link to="/auth?mode=signup&intent=employer" className="btn-copper inline-flex items-center justify-center gap-2 px-8 py-3 text-base">
            {t('employers.cta.signup')}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link
            to="/auth?intent=employer"
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-ink/25 px-8 text-base font-medium transition-colors hover:bg-ink/5"
          >
            {t('employers.cta.signin')}
          </Link>
        </div>
      </div>
    </section>
  );
}

// ─── Registration Form ─────────────────────────────────
type FieldKey = keyof EmployerForm;

function Field({ id, label, optional, error, children }: {
  id: FieldKey;
  label: CopyKey;
  optional?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={`org-${id}`} className={labelClass}>
        {t(label)}
        {optional && <span className="font-normal text-ink-muted"> ({t('employers.form.optional')})</span>}
      </label>
      {children}
      {error && <p id={`org-${id}-error`} className={errorClass}>{error}</p>}
    </div>
  );
}

function RegistrationForm({ onSubmit }: { onSubmit: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState<EmployerForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [submitted, setSubmitted] = useState(false);
  const register = trpc.organization.register.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      onSubmit();
    },
  });

  const updateField = (field: FieldKey, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => { const next = { ...prev }; delete next[field]; return next; });
  };

  const validateStep = (which: 1 | 2): boolean => {
    const next: Partial<Record<FieldKey, string>> = {};
    if (which === 1) {
      if (form.companyName.trim().length < 2) next.companyName = t('employers.form.error.name');
      if (!form.industry) next.industry = t('employers.form.error.industry');
      if (!form.companySize) next.companySize = t('employers.form.error.size');
      if (form.website && !/^https?:\/\/.+/.test(form.website)) next.website = t('employers.form.error.website');
    } else {
      if (form.contactName.trim().length < 2) next.contactName = t('employers.form.error.contactName');
      if (!form.contactTitle.trim()) next.contactTitle = t('employers.form.error.contactTitle');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())) next.contactEmail = t('employers.form.error.contactEmail');
    }
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) document.getElementById(`org-${first}`)?.focus();
    return !first;
  };

  const inputProps = (id: FieldKey) => ({
    id: `org-${id}`,
    value: form[id],
    'aria-invalid': errors[id] ? true : undefined,
    'aria-describedby': errors[id] ? `org-${id}-error` : undefined,
    className: `${inputClass} ${errors[id] ? 'border-red-700' : ''}`,
  });

  if (submitted) {
    return <StatusView status="pending" organizationName={form.companyName} />;
  }

  const submitError = register.error
    ? register.error.data?.code === 'CONFLICT'
      ? t('employers.form.error.CONFLICT')
      : t('employers.form.error.generic')
    : null;

  return (
    <section className={`${shell} py-16 sm:py-24`} aria-labelledby="org-form-title">
      <div className="max-w-2xl border-t border-ink pt-8">
        <p className="label-mono text-ink-muted">{t('employers.form.step.of', { step })}</p>
        <h2 id="org-form-title" className="mt-4 font-display text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-[0.98] tracking-[-0.04em]">
          {t('employers.form.title')}
        </h2>
        <p className="mt-3 text-base text-ink-muted">{t('employers.form.subtitle')}</p>

        <form
          noValidate
          className="mt-10 space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (step === 1) {
              if (validateStep(1)) setStep(2);
            } else if (validateStep(2)) {
              register.mutate({ ...form, country: form.country || undefined });
            }
          }}
        >
          {step === 1 ? (
            <fieldset className="space-y-6">
              <legend className="mb-2 font-display text-2xl font-medium tracking-[-0.03em]">{t('employers.form.business.title')}</legend>
              <Field id="companyName" label="employers.form.name" error={errors.companyName}>
                <StableInput {...inputProps('companyName')} type="text" autoComplete="organization" required
                  onChange={(e) => updateField('companyName', e.target.value)} />
              </Field>
              <Field id="registrationNumber" label="employers.form.regNo" optional>
                <StableInput {...inputProps('registrationNumber')} type="text" autoComplete="off"
                  onChange={(e) => updateField('registrationNumber', e.target.value)} />
              </Field>
              <div className="grid gap-6 sm:grid-cols-2">
                <Field id="industry" label="employers.form.industry" error={errors.industry}>
                  <StableSelect {...inputProps('industry')} required onChange={(e) => updateField('industry', e.target.value)}>
                    <option value="">{t('employers.form.industry.none')}</option>
                    {INDUSTRIES.map((industry) => <option key={industry} value={industry}>{industry}</option>)}
                  </StableSelect>
                </Field>
                <Field id="companySize" label="employers.form.size" error={errors.companySize}>
                  <StableSelect {...inputProps('companySize')} required onChange={(e) => updateField('companySize', e.target.value)}>
                    <option value="">{t('employers.form.size.none')}</option>
                    {COMPANY_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
                  </StableSelect>
                </Field>
              </div>
              <Field id="website" label="employers.form.website" optional error={errors.website}>
                <StableInput {...inputProps('website')} type="url" inputMode="url" autoComplete="url" placeholder="https://"
                  onChange={(e) => updateField('website', e.target.value)} />
              </Field>
              <Field id="description" label="employers.form.description" optional>
                <StableTextarea {...inputProps('description')} rows={3} className={`${inputClass} resize-y`}
                  onChange={(e) => updateField('description', e.target.value)} />
              </Field>
              <Field id="businessAddress" label="employers.form.address" optional>
                <StableInput {...inputProps('businessAddress')} type="text" autoComplete="street-address"
                  onChange={(e) => updateField('businessAddress', e.target.value)} />
              </Field>
              <div className="grid gap-6 sm:grid-cols-2">
                <Field id="city" label="employers.form.city" optional>
                  <StableInput {...inputProps('city')} type="text" autoComplete="address-level2"
                    onChange={(e) => updateField('city', e.target.value)} />
                </Field>
                <Field id="country" label="employers.form.country" optional>
                  <StableSelect {...inputProps('country')} onChange={(e) => updateField('country', e.target.value)}>
                    {COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
                  </StableSelect>
                </Field>
              </div>
              <button type="submit" className="btn-copper inline-flex w-full items-center justify-center gap-2 px-8 py-3 text-base sm:w-auto">
                {t('employers.form.next')}
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </fieldset>
          ) : (
            <fieldset className="space-y-6">
              <legend className="mb-2 font-display text-2xl font-medium tracking-[-0.03em]">{t('employers.form.contact.title')}</legend>
              <div className="grid gap-6 sm:grid-cols-2">
                <Field id="contactName" label="employers.form.contactName" error={errors.contactName}>
                  <StableInput {...inputProps('contactName')} type="text" autoComplete="name" required
                    onChange={(e) => updateField('contactName', e.target.value)} />
                </Field>
                <Field id="contactTitle" label="employers.form.contactTitle" error={errors.contactTitle}>
                  <StableInput {...inputProps('contactTitle')} type="text" autoComplete="organization-title" required
                    onChange={(e) => updateField('contactTitle', e.target.value)} />
                </Field>
              </div>
              <Field id="contactEmail" label="employers.form.contactEmail" error={errors.contactEmail}>
                <StableInput {...inputProps('contactEmail')} type="email" inputMode="email" autoComplete="email" required
                  onChange={(e) => updateField('contactEmail', e.target.value)} />
              </Field>
              <Field id="contactPhone" label="employers.form.contactPhone" optional>
                <StableInput {...inputProps('contactPhone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="+260"
                  onChange={(e) => updateField('contactPhone', e.target.value.replace(/[^0-9+\s]/g, '').slice(0, 20))} />
              </Field>
              <div className="flex items-start gap-3 rounded-xl border border-rule p-4">
                <ShieldCheck size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-copper-deep" />
                <div>
                  <p className="text-sm font-medium">{t('employers.step2.title')}</p>
                  <p className="mt-1 text-sm text-ink-muted">{t('employers.step2.body')}</p>
                </div>
              </div>
              {submitError && <p role="alert" className="text-sm text-red-800">{submitError}</p>}
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-ink/25 px-6 text-base font-medium hover:bg-ink/5"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                  {t('employers.form.back')}
                </button>
                <button type="submit" disabled={register.isPending} className="btn-copper inline-flex items-center justify-center gap-2 px-8 py-3 text-base disabled:opacity-60">
                  {register.isPending ? t('employers.form.submitting') : t('employers.form.submit')}
                </button>
              </div>
            </fieldset>
          )}
        </form>
      </div>
    </section>
  );
}

// ─── Status View (after registration) ──────────────────
function StatusView({ status, organizationName }: { status: 'pending' | 'verified' | 'rejected'; organizationName: string }) {
  const Icon = status === 'verified' ? BadgeCheck : status === 'rejected' ? XCircle : Clock;
  const iconClass = status === 'verified' ? 'text-malachite' : status === 'rejected' ? 'text-red-700' : 'text-copper-deep';
  return (
    <section className={`${shell} py-16 sm:py-24`}>
      <div className="max-w-2xl border-t border-ink pt-8">
        <p className="label-mono text-ink-muted">{organizationName}</p>
        <h2 className="mt-4 flex items-start gap-3 font-display text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          <Icon size={32} aria-hidden="true" className={`mt-1 shrink-0 ${iconClass}`} />
          {t(`employers.status.${status}.title`)}
        </h2>
        <p className="mt-4 text-lg leading-relaxed text-ink-muted">
          {status === 'rejected' && !CONTACT_EMAIL ? t('employers.status.rejected.bodyNoContact') : t(`employers.status.${status}.body`)}
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          {status === 'rejected' ? (
            CONTACT_EMAIL && (
              <a href={`mailto:${CONTACT_EMAIL}`} className="btn-copper inline-flex items-center justify-center gap-2 px-8 py-3 text-base">
                {t('employers.status.contact')}
              </a>
            )
          ) : (
            <Link to="/employer/jobs" className="btn-copper inline-flex items-center justify-center gap-2 px-8 py-3 text-base">
              {t('employers.status.jobs')}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          )}
          {status === 'verified' && (
            <Link
              to="/talent"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-ink/25 px-8 text-base font-medium transition-colors hover:bg-ink/5"
            >
              {t('employers.status.talent')}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
