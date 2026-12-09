import React from 'react';
import { motion } from 'framer-motion';
import { Users, BarChart3, Target, Briefcase, Search, ChevronDown, Eye, Pencil, Mail } from 'lucide-react';
import { safeJSONParse } from '@/lib/safeJSON';

const animationProps = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, ease: [0.19, 1, 0.22, 1] as const },
};

const staggerContainer = {
  animate: { transition: { staggerChildren: 0.08 } },
};

const staggerItem = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.19, 1, 0.22, 1] as const } },
};

interface CandidateRecord {
  id: string;
  name: string;
  profession: string;
  location: string;
  wriScore: number;
  levav28Day: number;
  status: 'active' | 'onboarding' | 'completed';
  appliedJobs: number;
}

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-emerald-500/10 text-emerald-800 border-emerald-500/20',
  onboarding: 'bg-[#A8541F]/10 text-[#8A4316] border-[#A8541F]/20',
  completed: 'bg-[#0E5A47]/10 text-[#0E5A47] border-[#0E5A47]/20',
};

const MOCK_CANDIDATES: CandidateRecord[] = [
  { id: '1', name: 'Amara Okafor', profession: 'Software Engineer', location: 'Lagos, Nigeria', wriScore: 78, levav28Day: 14, status: 'active', appliedJobs: 12 },
  { id: '2', name: 'Jean-Pierre Mulamba', profession: 'Data Analyst', location: 'Kinshasa, DRC', wriScore: 62, levav28Day: 8, status: 'onboarding', appliedJobs: 5 },
  { id: '3', name: 'Zara Mensah', profession: 'UX Designer', location: 'Accra, Ghana', wriScore: 85, levav28Day: 28, status: 'completed', appliedJobs: 18 },
  { id: '4', name: 'Kofi Asante', profession: 'Product Manager', location: 'Accra, Ghana', wriScore: 55, levav28Day: 21, status: 'active', appliedJobs: 9 },
  { id: '5', name: 'Amina Diallo', profession: 'Marketing Specialist', location: 'Dakar, Senegal', wriScore: 71, levav28Day: 3, status: 'onboarding', appliedJobs: 2 },
  { id: '6', name: 'Thabo Mokoena', profession: 'DevOps Engineer', location: 'Johannesburg, SA', wriScore: 68, levav28Day: 16, status: 'active', appliedJobs: 7 },
];

function getCandidates(): CandidateRecord[] {
  const talentProfiles = safeJSONParse<{
    name?: string;
    profession?: string;
    location?: string;
    wriScore?: number;
    levav28Day?: number;
    status?: string;
    appliedJobs?: number;
  }[]>(localStorage.getItem('talent_profiles'), []);

  if (talentProfiles.length === 0) return MOCK_CANDIDATES;

  return talentProfiles.map((t, i) => ({
    id: `c-${i}`,
    name: t.name || 'Unnamed Candidate',
    profession: t.profession || '-',
    location: t.location || '-',
    wriScore: t.wriScore ?? 50,
    levav28Day: t.levav28Day ?? 0,
    status: (t.status as 'active' | 'onboarding' | 'completed') || 'active',
    appliedJobs: t.appliedJobs ?? 0,
  }));
}

export default function CandidatesSection(): React.JSX.Element {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [showStatusDropdown, setShowStatusDropdown] = React.useState(false);

  const candidates = getCandidates();
  const totalCandidates = candidates.length || 385;
  const levav28Active = 128;
  const readyToHire = 89;

  const filteredCandidates = candidates.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.profession.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.location.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const kpiCards = [
    { label: 'Total Candidates', value: totalCandidates, icon: Users, accent: '#A8541F' },
    { label: 'Levav 28 Active', value: levav28Active, icon: Target, accent: '#A8541F' },
    { label: 'Ready to Hire', value: readyToHire, icon: Briefcase, accent: '#0E5A47' },
  ];

  const statusOptions = [
    { value: 'all', label: 'All Statuses' },
    { value: 'active', label: 'Active' },
    { value: 'onboarding', label: 'Onboarding' },
    { value: 'completed', label: 'Completed' },
  ];

  return (
    <motion.div {...animationProps} className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-ink">Candidates</h2>
      </div>

      {/* KPI Cards */}
      <motion.div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        variants={staggerContainer}
        initial="initial"
        animate="animate"
      >
        {kpiCards.map((kpi) => (
          <motion.div
            key={kpi.label}
            variants={staggerItem}
            className="bg-ink/[0.03] backdrop-blur-xl border border-rule rounded-2xl p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm text-[#5E584F]">{kpi.label}</span>
              <div className="p-2 rounded-lg" style={{ backgroundColor: `${kpi.accent}15` }}>
                <kpi.icon size={18} style={{ color: kpi.accent }} />
              </div>
            </div>
            <div className="text-3xl font-bold text-ink">{kpi.value}</div>
          </motion.div>
        ))}
      </motion.div>

      {/* Data Table */}
      <motion.div
        {...animationProps}
        className="bg-ink/[0.03] backdrop-blur-xl border border-rule rounded-2xl p-6"
        transition={{ ...animationProps.transition, delay: 0.2 }}
      >
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="relative flex-1 max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E584F]" />
            <input
              type="text"
              placeholder="Search candidates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-ink/[0.03] border border-rule rounded-xl py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-[#5E584F] focus:outline-none focus:border-[#A8541F]/40 transition-colors"
            />
          </div>

          <div className="relative">
            <button
              onClick={() => setShowStatusDropdown(!showStatusDropdown)}
              className="flex items-center gap-2 bg-ink/[0.03] border border-rule rounded-xl py-2.5 px-4 text-sm text-ink hover:border-ink/[0.15] transition-colors"
            >
              <span className="text-[#5E584F]">Status:</span>
              {statusOptions.find((s) => s.value === statusFilter)?.label}
              <ChevronDown size={14} className="text-[#5E584F]" />
            </button>
            {showStatusDropdown && (
              <div className="absolute right-0 top-full mt-2 w-44 bg-[#FFFFFF] border border-rule rounded-xl overflow-hidden z-10 shadow-xl">
                {statusOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => {
                      setStatusFilter(option.value);
                      setShowStatusDropdown(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-ink/[0.05] ${
                      statusFilter === option.value ? 'text-[#8A4316]' : 'text-[#5E584F]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-rule">
                <th className="py-3 px-4 text-xs font-medium text-[#5E584F] uppercase tracking-wider">Name</th>
                <th className="py-3 px-4 text-xs font-medium text-[#5E584F] uppercase tracking-wider">Profession</th>
                <th className="py-3 px-4 text-xs font-medium text-[#5E584F] uppercase tracking-wider">Location</th>
                <th className="py-3 px-4 text-xs font-medium text-[#5E584F] uppercase tracking-wider">Levav 28</th>
                <th className="py-3 px-4 text-xs font-medium text-[#5E584F] uppercase tracking-wider">Status</th>
                <th className="py-3 px-4 text-xs font-medium text-[#5E584F] uppercase tracking-wider">Applied</th>
                <th className="py-3 px-4 text-xs font-medium text-[#5E584F] uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#5E584F]">
                    No candidates found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredCandidates.map((c) => (
                  <tr key={c.id} className="border-b border-rule hover:bg-ink/[0.02] transition-colors">
                    <td className="py-3 px-4 text-sm text-ink font-medium">{c.name}</td>
                    <td className="py-3 px-4 text-sm text-[#5E584F]">{c.profession}</td>
                    <td className="py-3 px-4 text-sm text-[#5E584F]">{c.location}</td>
                    <td className="py-3 px-4 text-sm text-[#5E584F]">Day {c.levav28Day}</td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[c.status] || STATUS_STYLES.active}`}>
                        {c.status.charAt(0).toUpperCase() + c.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-[#5E584F]">{c.appliedJobs}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button className="p-1.5 rounded-lg hover:bg-ink/[0.06] text-[#5E584F] hover:text-ink transition-colors" title="View Profile">
                          <Eye size={14} />
                        </button>
                        <button className="p-1.5 rounded-lg hover:bg-ink/[0.06] text-[#5E584F] hover:text-ink transition-colors" title="Edit">
                          <Pencil size={14} />
                        </button>
                        <button className="p-1.5 rounded-lg hover:bg-ink/[0.06] text-[#5E584F] hover:text-[#8A4316] transition-colors" title="Contact">
                          <Mail size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </motion.div>
  );
}
