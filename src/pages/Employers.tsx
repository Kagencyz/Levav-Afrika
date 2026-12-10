import { useState } from 'react';
import { Link } from 'react-router';
import { StableInput, StableTextarea, StableSelect } from '@/components/StableInputs';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  Phone,
  User,
  ChevronRight,
  ChevronLeft,
  BadgeCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { FREE_HIRES } from '@api/lib/jobsCatalog';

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

// ─── Animation Variants ────────────────────────────────
const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.1, duration: 0.7, ease: [0.19, 1, 0.22, 1] },
  }),
};

const staggerContainer = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1, delayChildren: 0.1 } },
};

// ─── Input Classes ─────────────────────────────────────
const inputClass = 'w-full px-4 py-3.5 bg-ink/[0.05] border border-rule rounded-xl text-ink placeholder:text-ink/65 focus:outline-none focus:border-[#A8541F] focus:ring-2 focus:ring-[#A8541F]/20 focus:bg-ink/[0.08] hover:border-ink/[0.2] transition-all duration-200 text-sm font-body';
const selectClass = 'w-full px-4 py-3.5 bg-ink/[0.05] border border-rule rounded-xl text-ink focus:outline-none focus:border-[#A8541F] focus:ring-2 focus:ring-[#A8541F]/20 focus:bg-ink/[0.08] hover:border-ink/[0.2] transition-all duration-200 text-sm font-body appearance-none cursor-pointer';
const labelClass = 'block text-ink/70 text-sm font-medium mb-2 font-body';
const requiredMark = <span className="text-[#8A4316]"> *</span>;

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
  website: '', description: '', businessAddress: '', city: '', country: '',
  contactName: '', contactTitle: '', contactEmail: '', contactPhone: '',
};

// ─── Mock Verified Employers ───────────────────────────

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
    <section className={`${shell} pb-12 pt-14 sm:pt-20`}>
      <p className="label-mono text-copper-deep">{t('employers.eyebrow')}</p>
      <h1 className="mt-5 max-w-5xl font-display text-[clamp(2.5rem,9vw,7rem)] font-semibold leading-[0.98] tracking-[-0.04em] text-balance">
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
    </section>
  );
}

function Offer() {
  const points = [
    { title: t('employers.post.title'), body: t('employers.post.body') },
    { title: t('employers.applicants.title'), body: t('employers.applicants.body') },
    { title: t('employers.search.title'), body: t('employers.search.body') },
    { title: t('employers.hires.title'), body: t('employers.hires.body', { free: FREE_HIRES }) },
  ];
  return (
    <section className={`${shell} pb-16 sm:pb-24`}>
      <ul className="grid border-b border-rule md:grid-cols-2 md:gap-x-12">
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
function RegistrationForm({ onSubmit }: { onSubmit: () => void }) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<EmployerForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof EmployerForm, string>>>({});
  const [submitted, setSubmitted] = useState(false);
  const register = trpc.organization.register.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      onSubmit();
    },
  });

  const updateField = (field: keyof EmployerForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });
  };

  const validateStep = (s: number): boolean => {
    const newErrors: Partial<Record<keyof EmployerForm, string>> = {};
    if (s === 1) {
      if (!form.companyName.trim()) newErrors.companyName = 'Company name is required';
      if (!form.industry) newErrors.industry = 'Select an industry';
      if (!form.companySize) newErrors.companySize = 'Select company size';
      if (form.website && !/^https?:\/\/.+/.test(form.website)) newErrors.website = 'Enter a valid URL';
    }
    if (s === 2) {
      if (!form.contactName.trim()) newErrors.contactName = 'Contact name is required';
      if (!form.contactTitle.trim()) newErrors.contactTitle = 'Contact title is required';
      if (!form.contactEmail.trim()) newErrors.contactEmail = 'Email is required';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail)) newErrors.contactEmail = 'Valid email required';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (validateStep(2)) {
      register.mutate(form);
    }
  };

  if (submitted) {
    return <StatusView status="pending" organizationName={form.companyName} />;
  }

  return (
    <section className="py-24 bg-paper">
      <div className="max-w-[640px] mx-auto px-6">
        <motion.div className="text-center mb-8"
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
          <ShieldCheck className="w-10 h-10 text-[#8A4316] mx-auto mb-4" />
          <h2 className="font-display text-3xl text-ink mb-2">Employer Registration</h2>
          <p className="text-ink/65 text-sm">Complete your business profile for verification</p>
        </motion.div>

        {/* Step Indicator */}
        <div className="flex items-center gap-0 mb-8 max-w-xs mx-auto">
          <div className="flex-1 flex flex-col items-center gap-2">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
              step >= 1 ? 'bg-[#A8541F] text-white' : 'bg-ink/[0.05] text-ink/65 border border-rule'}`}>
              {step > 1 ? <CheckCircle2 size={18} /> : '1'}
            </div>
            <span className={`text-xs ${step >= 1 ? 'text-ink' : 'text-ink/65'}`}>Business</span>
          </div>
          <div className="flex-1 h-[2px] bg-ink/[0.1] mx-2 relative">
            <motion.div className="absolute inset-y-0 left-0 bg-[#A8541F] rounded-full" animate={{ width: step >= 2 ? '100%' : '0%' }} transition={{ duration: 0.3 }} />
          </div>
          <div className="flex-1 flex flex-col items-center gap-2">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
              step >= 2 ? 'bg-[#A8541F] text-white' : 'bg-ink/[0.05] text-ink/65 border border-rule'}`}>
              {step > 2 ? <CheckCircle2 size={18} /> : '2'}
            </div>
            <span className={`text-xs ${step >= 2 ? 'text-ink' : 'text-ink/65'}`}>Contact</span>
          </div>
        </div>

        {/* Form Card */}
        <motion.div className="form-container bg-ink/[0.03] border border-rule rounded-2xl p-6 sm:p-8"
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div key="step1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-9 h-9 rounded-xl bg-[#A8541F]/10 flex items-center justify-center">
                    <Building2 size={18} className="text-[#8A4316]" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-ink font-display">Business Information</h3>
                    <p className="text-xs text-ink/65">Tell us about your company</p>
                  </div>
                </div>

                {/* Company Name */}
                <div>
                  <label className={labelClass}>Company Name{requiredMark}</label>
                  <StableInput type="text" inputMode="text" enterKeyHint="next" autoComplete="organization" value={form.companyName} onChange={(e) => updateField('companyName', e.target.value)}
                    placeholder="e.g. BongoHive" className={`${inputClass} ${errors.companyName ? 'border-red-400/50' : ''}`} />
                  {errors.companyName && <p className="text-red-800 text-xs mt-1.5">{errors.companyName}</p>}
                </div>

                {/* Registration Number */}
                <div>
                  <label className={labelClass}>Business Registration Number <span className="text-ink/65">(optional)</span></label>
                  <StableInput type="text" inputMode="text" enterKeyHint="next" autoComplete="off" value={form.registrationNumber} onChange={(e) => updateField('registrationNumber', e.target.value)}
                    placeholder="e.g. BP123456789" className={inputClass} />
                </div>

                {/* Industry + Size */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Industry{requiredMark}</label>
                    <StableSelect value={form.industry} onChange={(e) => updateField('industry', e.target.value)}
                      className={`${selectClass} ${errors.industry ? 'border-red-400/50' : ''}`}>
                      <option value="" className="bg-[#FFFFFF]">Select industry</option>
                      {INDUSTRIES.map((ind) => <option key={ind} value={ind} className="bg-[#FFFFFF]">{ind}</option>)}
                    </StableSelect>
                    {errors.industry && <p className="text-red-800 text-xs mt-1.5">{errors.industry}</p>}
                  </div>
                  <div>
                    <label className={labelClass}>Company Size{requiredMark}</label>
                    <StableSelect value={form.companySize} onChange={(e) => updateField('companySize', e.target.value)}
                      className={`${selectClass} ${errors.companySize ? 'border-red-400/50' : ''}`}>
                      <option value="" className="bg-[#FFFFFF]">Select size</option>
                      {COMPANY_SIZES.map((s) => <option key={s} value={s} className="bg-[#FFFFFF]">{s}</option>)}
                    </StableSelect>
                    {errors.companySize && <p className="text-red-800 text-xs mt-1.5">{errors.companySize}</p>}
                  </div>
                </div>

                {/* Website */}
                <div>
                  <label className={labelClass}>Website <span className="text-ink/65">(optional)</span></label>
                  <StableInput type="url" inputMode="url" enterKeyHint="next" autoComplete="url" value={form.website} onChange={(e) => updateField('website', e.target.value)}
                    placeholder="https://yourcompany.com" className={`${inputClass} ${errors.website ? 'border-red-400/50' : ''}`} />
                  {errors.website && <p className="text-red-800 text-xs mt-1.5">{errors.website}</p>}
                </div>

                {/* Description */}
                <div>
                  <label className={labelClass}>Company Description <span className="text-ink/65">(optional)</span></label>
                  <StableTextarea inputMode="text" enterKeyHint="next" autoComplete="off" value={form.description} onChange={(e) => updateField('description', e.target.value)}
                    placeholder="Brief description of your company..." rows={3} className={`${inputClass} resize-none`} />
                </div>

                {/* Address */}
                <div>
                  <label className={labelClass}>Business Address <span className="text-ink/65">(optional)</span></label>
                  <StableInput type="text" inputMode="text" enterKeyHint="next" autoComplete="street-address" value={form.businessAddress} onChange={(e) => updateField('businessAddress', e.target.value)}
                    placeholder="Street address" className={inputClass} />
                </div>

                {/* City + Country */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>City</label>
                    <StableInput type="text" inputMode="text" enterKeyHint="next" autoComplete="address-level2" value={form.city} onChange={(e) => updateField('city', e.target.value)}
                      placeholder="Lusaka" className={inputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>Country</label>
                    <StableSelect value={form.country} onChange={(e) => updateField('country', e.target.value)} className={selectClass}>
                      <option value="" className="bg-[#FFFFFF]">Select country</option>
                      {COUNTRIES.map((c) => <option key={c} value={c} className="bg-[#FFFFFF]">{c}</option>)}
                    </StableSelect>
                  </div>
                </div>

                <motion.button onClick={() => { if (validateStep(1)) setStep(2); }}
                  className="btn-lime w-full inline-flex items-center justify-center gap-2 py-3.5 mt-4"
                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  Next: Contact Person <ChevronRight size={18} />
                </motion.button>
              </motion.div>
            ) : (
              <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-5">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-9 h-9 rounded-xl bg-[#0E5A47]/10 flex items-center justify-center">
                    <User size={18} className="text-[#0E5A47]" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-ink font-display">Contact Person</h3>
                    <p className="text-xs text-ink/65">Who we&apos;ll verify and communicate with</p>
                  </div>
                </div>

                {/* Contact Name + Title */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Full Name{requiredMark}</label>
                    <StableInput type="text" inputMode="text" enterKeyHint="next" autoComplete="name" value={form.contactName} onChange={(e) => updateField('contactName', e.target.value)}
                      placeholder="John Doe" className={`${inputClass} ${errors.contactName ? 'border-red-400/50' : ''}`} />
                    {errors.contactName && <p className="text-red-800 text-xs mt-1.5">{errors.contactName}</p>}
                  </div>
                  <div>
                    <label className={labelClass}>Job Title{requiredMark}</label>
                    <StableInput type="text" inputMode="text" enterKeyHint="next" autoComplete="organization-title" value={form.contactTitle} onChange={(e) => updateField('contactTitle', e.target.value)}
                      placeholder="HR Director" className={`${inputClass} ${errors.contactTitle ? 'border-red-400/50' : ''}`} />
                    {errors.contactTitle && <p className="text-red-800 text-xs mt-1.5">{errors.contactTitle}</p>}
                  </div>
                </div>

                {/* Contact Email */}
                <div>
                  <label className={labelClass}>Work Email{requiredMark}</label>
                  <StableInput type="email" inputMode="email" enterKeyHint="next" autoComplete="email" value={form.contactEmail} onChange={(e) => updateField('contactEmail', e.target.value)}
                    placeholder="john@company.com" className={`${inputClass} ${errors.contactEmail ? 'border-red-400/50' : ''}`} />
                  {errors.contactEmail && <p className="text-red-800 text-xs mt-1.5">{errors.contactEmail}</p>}
                  <p className="text-ink/65 text-xs mt-1.5">We&apos;ll send verification instructions to this email</p>
                </div>

                {/* Contact Phone */}
                <div>
                  <label className={labelClass}>Phone Number <span className="text-ink/65">(optional)</span></label>
                  <StableInput type="tel" inputMode="tel" enterKeyHint="done" autoComplete="tel" value={form.contactPhone} onChange={(e) => updateField('contactPhone', e.target.value.replace(/[^0-9\s]/g, '').slice(0, 12))}
                    placeholder="+260 97X XXX XXX" className={inputClass} />
                </div>

                {/* Verification Notice */}
                <div className="bg-[#A8541F]/5 border border-[#A8541F]/20 rounded-xl p-4 flex items-start gap-3">
                  <ShieldCheck size={18} className="text-[#8A4316] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-ink text-sm font-medium">{t('employers.step2.title')}</p>
                    <p className="text-ink/65 text-xs mt-1">{t('employers.step2.body')}</p>
                  </div>
                </div>

                <div className="flex flex-col gap-3 pt-2">
                  {register.error && (
                    <p role="alert" className="text-red-800 text-sm text-center">
                      {register.error.message}
                    </p>
                  )}
                  <motion.button onClick={handleSubmit} disabled={register.isPending}
                    className="btn-lime w-full inline-flex items-center justify-center gap-2 py-3.5 disabled:opacity-50"
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                    <ShieldCheck size={18} /> {register.isPending ? 'Submitting…' : 'Submit for Verification'}
                  </motion.button>
                  <motion.button onClick={() => setStep(1)}
                    className="inline-flex items-center justify-center gap-1.5 text-sm text-ink/65 hover:text-ink transition-colors py-2"
                    whileHover={{ x: -3 }} whileTap={{ scale: 0.98 }}>
                    <ChevronLeft size={16} /> Back to Business Info
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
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
        <p className="mt-4 text-lg leading-relaxed text-ink-muted">{t(`employers.status.${status}.body`)}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          {status === 'rejected' ? (
            <Link to="/contact" className="btn-copper inline-flex items-center justify-center gap-2 px-8 py-3 text-base">
              {t('employers.status.contact')}
            </Link>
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
