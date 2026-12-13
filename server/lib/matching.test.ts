import { describe, expect, it } from 'vitest';
import { familiesForCategory, matchJob, roleForOwnTitle, roleFromTitle, type MatchJob, type MatchProfile } from './matching';

const profile: MatchProfile = {
  roleId: 'role-accountant',
  roleName: 'Accountant',
  familySlug: 'finance-accounting',
  familyName: 'Finance and Accounting',
  seniority: 'mid',
  province: 'Lusaka',
  skills: ['Excel', 'IFRS', 'Pastel accounting'],
  experience: [{ title: 'Accounts Assistant', roleId: 'role-accounts-assistant' }],
};

const job = (overrides: Partial<MatchJob> = {}): MatchJob => ({
  roleId: null,
  familySlugs: [],
  category: 'other',
  title: 'Something',
  seniority: 'mid',
  province: 'Lusaka',
  city: null,
  workMode: 'on_site',
  skills: [],
  ...overrides,
});

describe('matchJob', () => {
  it('explains a same-role match with skills, level and place, and lists what is missing', () => {
    const match = matchJob(profile, job({ roleId: 'role-accountant', skills: ['excel', ' IFRS ', 'Payroll', 'Excel'] }));
    expect(match?.reasons).toEqual([
      { kind: 'role', role: 'Accountant' },
      { kind: 'skills', skills: ['excel', 'IFRS'] },
      { kind: 'level', level: 'mid' },
      { kind: 'place', province: 'Lusaka' },
    ]);
    expect(match?.notes).toEqual([{ kind: 'missingSkills', skills: ['Payroll'] }]);
  });

  it('uses the field when the role differs, never both', () => {
    const match = matchJob(profile, job({ roleId: 'role-finance-manager', familySlugs: ['finance-accounting'] }));
    expect(match?.reasons[0]).toEqual({ kind: 'field', field: 'Finance and Accounting' });
    expect(match?.reasons.some((reason) => reason.kind === 'role')).toBe(false);
  });

  it('counts past experience as a reason when it names the job role', () => {
    const match = matchJob({ ...profile, roleId: null, roleName: null, familySlug: null, familyName: null }, job({ roleId: 'role-accounts-assistant' }));
    expect(match?.reasons).toContainEqual({ kind: 'experience', title: 'Accounts Assistant' });
  });

  it('never matches on place or level alone', () => {
    expect(matchJob(profile, job({ familySlugs: ['health'], skills: ['Nursing'] }))).toBeNull();
    expect(matchJob({ ...profile, roleId: null, familySlug: null, skills: [], experience: [] }, job())).toBeNull();
  });

  it('flags a level two or more steps away and ranks it lower', () => {
    const near = matchJob(profile, job({ roleId: 'role-accountant', seniority: 'senior' }))!;
    const far = matchJob(profile, job({ roleId: 'role-accountant', seniority: 'executive' }))!;
    expect(near.notes).toEqual([]);
    expect(far.notes).toContainEqual({ kind: 'level', level: 'executive' });
    expect(far.weight).toBeLessThan(near.weight);
  });

  it('says remote, or names a different place as worth knowing', () => {
    expect(matchJob(profile, job({ roleId: 'role-accountant', workMode: 'remote', province: 'Copperbelt' }))?.reasons).toContainEqual({ kind: 'remote' });
    expect(matchJob(profile, job({ roleId: 'role-accountant', province: 'Copperbelt', city: 'Kitwe' }))?.notes).toContainEqual({ kind: 'elsewhere', place: 'Kitwe, Copperbelt' });
    expect(matchJob({ ...profile, province: 'Copperbelt' }, job({ roleId: 'role-accountant', province: 'Lusaka', city: 'Lusaka' }))?.notes).toContainEqual({ kind: 'elsewhere', place: 'Lusaka' });
  });

  it('ranks a role match above a single shared skill', () => {
    const role = matchJob(profile, job({ roleId: 'role-accountant' }))!;
    const skill = matchJob(profile, job({ skills: ['Excel'] }))!;
    expect(role.weight).toBeGreaterThan(skill.weight);
  });
});

describe('roleFromTitle', () => {
  const names = [
    { normalized: 'accountant', roleId: 'a' },
    { normalized: 'accounts assistant', roleId: 'b' },
    { normalized: 'nurse', roleId: 'c' },
  ];
  it('finds the longest role named in a title, as whole words', () => {
    expect(roleFromTitle('Senior Accountant – Lusaka', names)).toBe('a');
    expect(roleFromTitle('Accounts Assistant (Contract)', names)).toBe('b');
    expect(roleFromTitle('Nursery Teacher', names)).toBeNull();
  });
});

describe('roleForOwnTitle', () => {
  const names = [{ normalized: 'accountant', roleId: 'a' }];
  it('only takes a member\'s title as a role when it is exactly that role', () => {
    expect(roleForOwnTitle('Accountant', names)).toBe('a');
    expect(roleForOwnTitle(' accountant. ', names)).toBe('a');
    expect(roleForOwnTitle('Assistant to the Accountant', names)).toBeNull();
    expect(roleForOwnTitle('Senior Accountant', names)).toBeNull();
  });
});

describe('familiesForCategory', () => {
  it('maps clear categories and leaves unclear ones empty', () => {
    expect(familiesForCategory('accounting-finance')).toEqual(['finance-accounting']);
    expect(familiesForCategory('administration')).toEqual([]);
    expect(familiesForCategory('not-a-category')).toEqual([]);
  });
});
