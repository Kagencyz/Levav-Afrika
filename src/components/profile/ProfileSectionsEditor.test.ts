import { describe, expect, it } from 'vitest';
import { buildProfileItemInput, type ProfileItemKind } from './ProfileSectionsEditor';

describe('profile section item input', () => {
  const expectedFields: Record<ProfileItemKind, Record<string, string>> = {
    experience: { title: 'Bursar', organisation: 'Community School' },
    education: { qualification: 'Diploma', institution: 'Copperbelt University' },
    project: { title: 'Solar installation', description: 'Installed a community system' },
    certification: { name: 'Electrical safety', issuer: 'Trade Council' },
    link: { label: 'Portfolio', url: 'https://example.com/work' },
  };

  it.each(Object.keys(expectedFields) as ProfileItemKind[])(
    'maps a %s draft to its server input without losing privacy controls',
    (kind) => {
      const fields = Object.values(expectedFields[kind]);
      const input = buildProfileItemInput(
        kind,
        {
          primary: `  ${fields[0]}  `,
          secondary: `  ${fields[1]}  `,
          visibility: 'signed_in',
          featured: true,
        },
        3,
      );

      expect(input).toEqual({
        kind,
        ...expectedFields[kind],
        visibility: 'signed_in',
        featured: true,
        displayOrder: 3,
      });
    },
  );

  it('keeps new items private and unfeatured when the default draft is used', () => {
    const input = buildProfileItemInput(
      'experience',
      {
        primary: 'Nurse',
        secondary: 'District Hospital',
        visibility: 'private',
        featured: false,
      },
      0,
    );

    expect(input).toMatchObject({ visibility: 'private', featured: false, displayOrder: 0 });
  });
});
