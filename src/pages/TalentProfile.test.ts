import { describe, expect, it } from 'vitest';
import { profileAbout } from './TalentProfile';

describe('legacy profile rendering', () => {
  it('renders the existing biography while a newly migrated about field is null', () => {
    expect(profileAbout({ about: null, bio: 'Legacy professional biography' }))
      .toBe('Legacy professional biography');
  });

  it('prefers a member-authored about field after they save it', () => {
    expect(profileAbout({ about: 'Current profile', bio: 'Legacy biography' }))
      .toBe('Current profile');
  });
});
