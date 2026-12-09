import { Link, useLocation } from 'react-router';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Circle,
  LayoutDashboard,
  Loader2,
  MapPin,
  Settings,
  Target,
  UserRound,
} from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';

const navigation = [
  { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
  { label: 'My Profile', path: '/profile/create', icon: UserRound },
  { label: 'Opportunities', path: '/opportunities', icon: BriefcaseBusiness },
  { label: 'Settings', path: '/settings', icon: Settings },
];

const goalLabels: Record<string, string> = {
  develop: 'Develop my career',
  'find-job': 'Find a job',
  'find-quickwork': 'Find QuickWork',
  hire: 'Hire talent',
  'post-quickwork': 'Post QuickWork',
  'find-volunteer': 'Find volunteer work',
  'post-volunteer': 'Post volunteer work',
  learn: 'Learn new skills',
  community: 'Join the community',
};

function Sidebar() {
  const { pathname } = useLocation();
  return (
    <aside className="border-b border-rule bg-white md:fixed md:inset-y-[72px] md:left-0 md:w-56 md:border-b-0 md:border-r">
      <nav aria-label="Dashboard navigation" className="flex gap-1 overflow-x-auto p-3 md:flex-col md:p-4">
        {navigation.map((item) => {
          const active = pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={active ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors ${
                active
                  ? 'border-[#A8541F]/20 bg-[#A8541F]/10 text-[#8A4316]'
                  : 'border-transparent text-[#5E584F] hover:bg-ink/5 hover:text-ink'
              }`}
            >
              <item.icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

function ProgressRing({ value }: { value: number }) {
  return (
    <div
      className="grid h-14 w-14 place-items-center rounded-full"
      style={{ background: `conic-gradient(#A8541F ${value}%, rgba(20, 18, 15,.08) 0)` }}
      aria-label={`${value}% complete`}
    >
      <div className="grid h-11 w-11 place-items-center rounded-full bg-white text-sm font-semibold text-ink">
        {value}%
      </div>
    </div>
  );
}

function EmptyState({ title, description, href, action }: {
  title: string;
  description: string;
  href: string;
  action: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-rule bg-ink/[0.02] p-6 text-center">
      <Circle className="mx-auto mb-3 h-7 w-7 text-ink/65" aria-hidden="true" />
      <h3 className="text-sm font-medium text-ink">{title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[#5E584F]">{description}</p>
      <Link to={href} className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#8A4316] hover:underline">
        {action}<ArrowRight className="h-3 w-3" aria-hidden="true" />
      </Link>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const summary = trpc.dashboard.summary.useQuery(undefined, { retry: 1 });
  const data = summary.data;
  const firstName = data?.account?.name.split(' ')[0] || user?.firstName || 'there';

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Sidebar />
      <main className="p-4 sm:p-6 md:ml-56 md:p-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-7">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#8A4316]">Your workspace</p>
            <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Welcome, {firstName}</h1>
            <p className="mt-1 text-sm text-[#5E584F]">Real progress from your Levav account.</p>
          </div>

          {summary.isPending ? (
            <div className="grid min-h-64 place-items-center rounded-2xl border border-rule bg-ink/[0.02]">
              <Loader2 className="h-7 w-7 animate-spin text-[#8A4316]" aria-label="Loading dashboard" />
            </div>
          ) : summary.isError || !data?.account ? (
            <div role="alert" className="rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
              <h2 className="font-medium">We couldn’t load your dashboard</h2>
              <p className="mt-1 text-sm text-[#5E584F]">Refresh the page. If this continues, your session may need to be renewed.</p>
            </div>
          ) : (
            <div className="space-y-6">
              <section aria-label="Account summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Profile', value: `${data.profileCompletion}%`, detail: data.talentProfile ? 'Database profile' : 'Not created', icon: UserRound },
                  { label: 'Onboarding', value: data.onboarding ? 'Complete' : 'Pending', detail: data.onboarding ? goalLabels[data.onboarding.primaryGoal] ?? data.onboarding.primaryGoal : 'Choose your goals', icon: CheckCircle2 },
                  { label: 'Organizations', value: String(data.organizations.length), detail: data.organizations.length ? 'Active memberships' : 'No memberships', icon: Building2 },
                  { label: 'Applications', value: String(data.applications.total), detail: data.applications.available ? 'Tracked applications' : 'Jobs system coming next', icon: BriefcaseBusiness },
                ].map((stat, index) => (
                  <motion.article
                    key={stat.label}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="rounded-2xl border border-rule bg-ink/[0.03] p-5"
                  >
                    <stat.icon className="mb-5 h-5 w-5 text-[#8A4316]" aria-hidden="true" />
                    <p className="text-xs uppercase tracking-wider text-[#5E584F]">{stat.label}</p>
                    <p className="mt-1 text-2xl font-semibold">{stat.value}</p>
                    <p className="mt-1 truncate text-xs text-[#5E584F]">{stat.detail}</p>
                  </motion.article>
                ))}
              </section>

              <section className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
                <article className="rounded-2xl border border-rule bg-ink/[0.03] p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="font-semibold">Talent profile</h2>
                      <p className="mt-1 text-xs text-[#5E584F]">Your public professional identity.</p>
                    </div>
                    <ProgressRing value={data.profileCompletion} />
                  </div>
                  {data.talentProfile ? (
                    <div className="mt-6 space-y-4">
                      <div>
                        <p className="text-lg font-medium">{data.talentProfile.name}</p>
                        <p className="text-sm text-[#5E584F]">{data.talentProfile.category || 'Category not set'}</p>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[#5E584F]">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {data.talentProfile.location || 'Location not set'}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {data.talentProfile.skills.length ? data.talentProfile.skills.map((skill) => (
                          <span key={skill} className="rounded-full bg-ink/5 px-2.5 py-1 text-xs text-[#5E584F]">{skill}</span>
                        )) : <span className="text-xs text-[#5E584F]">No skills added yet</span>}
                      </div>
                      <Link to="/profile/create" className="inline-flex items-center gap-1 text-sm font-medium text-[#8A4316] hover:underline">
                        Edit profile<ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-6">
                      <EmptyState title="Create your talent profile" description="Add your skills, location, category, and professional story so employers can discover you." href="/profile/create" action="Build profile" />
                    </div>
                  )}
                </article>

                <article className="rounded-2xl border border-rule bg-ink/[0.03] p-5 sm:p-6">
                  <div className="flex items-center gap-2">
                    <Target className="h-5 w-5 text-[#8A4316]" aria-hidden="true" />
                    <h2 className="font-semibold">Next steps</h2>
                  </div>
                  <div className="mt-5 space-y-3">
                    {[
                      { done: Boolean(data.onboarding), label: 'Set your goals and current status', href: '/welcome' },
                      { done: Boolean(data.talentProfile), label: 'Create your talent profile', href: '/profile/create' },
                      { done: data.profileCompletion === 100, label: 'Complete every profile field', href: '/profile/create' },
                    ].map((step) => (
                      <Link key={step.label} to={step.href} className="flex items-center gap-3 rounded-xl border border-rule bg-ink/30 p-3 hover:border-[#A8541F]/20">
                        {step.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-[#8A4316]" /> : <Circle className="h-5 w-5 shrink-0 text-[#5E584F]" />}
                        <span className={`text-sm ${step.done ? 'text-[#5E584F] line-through' : 'text-ink'}`}>{step.label}</span>
                      </Link>
                    ))}
                  </div>
                  <div className="mt-5 border-t border-rule pt-5">
                    <p className="text-xs text-[#5E584F]">Signed in as</p>
                    <p className="mt-1 text-sm text-[#5E584F]">{data.account.email}</p>
                  </div>
                </article>
              </section>

              <section>
                <EmptyState
                  title="No application activity yet"
                  description="The production jobs and applications workflow is the next domain being built. Until then, this dashboard will show zero rather than demo records."
                  href="/opportunities"
                  action="Explore current opportunities"
                />
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
