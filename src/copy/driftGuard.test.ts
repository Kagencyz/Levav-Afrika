import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { enZM } from './locales/en-ZM';
import { RETIRED_ROUTES } from '@/lib/retiredRoutes';

const migratedSurfaces = [
  'src/pages/NotFound.tsx',
  'src/components/OfflineBanner.tsx',
  'src/pages/Auth.tsx',
  'src/pages/Welcome.tsx',
  'src/lib/onboardingRouting.ts',
  'src/pages/SkillGap.tsx',
  'src/pages/Opportunities.tsx',
  'src/pages/JobDetail.tsx',
  'src/pages/JobApply.tsx',
  'src/pages/MyJobs.tsx',
  'src/pages/EmployerJobs.tsx',
  'src/pages/AdminJobs.tsx',
  'src/components/jobs/jobUi.tsx',
  'src/components/jobs/JobForm.tsx',
  'src/pages/Home.tsx',
  'src/components/Footer.tsx',
  'src/pages/ProfileCreate.tsx',
  'src/pages/TalentDirectory.tsx',
  'src/pages/TalentProfile.tsx',
  'src/pages/TalentRequests.tsx',
  'src/pages/CvBuilder.tsx',
  'src/pages/CoverLetter.tsx',
  'src/pages/EmployerCv.tsx',
  'src/components/cv/CvDocument.tsx',
  'src/pages/Readiness.tsx',
  'src/pages/Dashboard.tsx',
  'src/pages/About.tsx',
  'src/pages/Contact.tsx',
  'src/pages/Employers.tsx',
  'src/components/Navbar.tsx',
  'src/components/MobileBottomNav.tsx',
];

const prohibited = [
  /\bgigs?\b/i,
  /\bLevav28\b/,
  /\bSkillSpace\b/i,
  /\bseamless\b/i,
  /\bleverage\b/i,
  /\brobust\b/i,
  /\bcutting-edge\b/i,
  /\brevolutionary\b/i,
  /\bgame-changing\b/i,
  /\bsupercharge\b/i,
  /\bempower\b/i,
  /\belevate\b/i,
  /\bunleash\b/i,
  /\bharness\b/i,
  /\bdelve\b/i,
  /\btapestry\b/i,
  /\bin today's fast-paced world\b/i,
  /\bwe're excited to announce\b/i,
  /\bit's important to note\b/i,
];

// WP-0004 migrates only the WRI empty state inside SkillGap. This pre-existing
// learning-plan sentence remains owned by that surface's later packet.
const grandfathered = [
  ['src/pages/SkillGap.tsx', 'Implement robust error handling patterns'],
] as const;

describe('copy drift guard', () => {
  it('keeps prohibited product language out of migrated surfaces', () => {
    const violations = migratedSurfaces.flatMap((path) => {
      const source = readFileSync(path, 'utf8')
        .split('\n')
        .filter((line) => !grandfathered.some(([knownPath, text]) => knownPath === path && line.includes(text)))
        .join('\n');
      return prohibited.filter((pattern) => pattern.test(source)).map((pattern) => `${path}: ${pattern}`);
    });
    expect(violations).toEqual([]);
  });
});

// PDR-0025: a live surface never tells a member that something is still being
// built, and never links to a retired prototype route.
const unfinished = /\b(in development|coming soon|coming next|being built|on the way|under construction|not available yet)\b/i;
const retiredPatterns = RETIRED_ROUTES.map(([from]) => {
  const hasParam = from.includes('/:');
  const base = from.replace(/\/:.*$/, '').replace(/[/]/g, '\\/');
  // A parameterised route is matched by its prefix; a plain one only as a whole path.
  return { from, pattern: new RegExp(`['"\`]${base}${hasParam ? '\\/' : `['"\`?#]`}`) };
});

describe('consistency guard (PDR-0025)', () => {
  it('keeps "still being built" language out of approved copy and live surfaces', () => {
    const copyHits = Object.entries(enZM).filter(([, value]) => unfinished.test(value)).map(([key]) => key);
    expect(copyHits).toEqual([]);
    const sourceHits = migratedSurfaces.filter((path) => unfinished.test(readFileSync(path, 'utf8')));
    expect(sourceHits).toEqual([]);
  });

  it('never links a live surface to a retired prototype route', () => {
    const shared = ['src/components/Footer.tsx', 'src/components/Layout.tsx', 'src/lib/onboardingRouting.ts'];
    const violations = [...migratedSurfaces, ...shared].flatMap((path) => {
      const source = readFileSync(path, 'utf8');
      return retiredPatterns.filter(({ pattern }) => pattern.test(source)).map(({ from }) => `${path}: ${from}`);
    });
    expect(violations).toEqual([]);
  });
});
