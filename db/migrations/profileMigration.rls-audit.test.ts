import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const migration = readFileSync(resolve('db/migrations/0008_professional_profile.sql'), 'utf8');
const hardening = readFileSync(resolve('db/migrations/0009_flowery_corsair.sql'), 'utf8');

describe('professional profile Data API ownership', () => {
  it('binds both INSERT and UPDATE checks to the authenticated user own talent', () => {
    for (const table of [
      'profile_experiences',
      'profile_education',
      'profile_projects',
      'profile_certifications',
      'profile_links',
    ]) {
      const talentOwnership = String.raw`EXISTS \(SELECT 1 FROM public\.talents t WHERE t\.id = talent_id AND t\.user_id = \(select auth\.uid\(\)\)\)`;

      expect(migration).toMatch(new RegExp(
        String.raw`ALTER POLICY ${table}_insert_own[\s\S]*?WITH CHECK \(owner_user_id = \(select auth\.uid\(\)\) AND ${talentOwnership}`,
      ));
      expect(migration).toMatch(new RegExp(
        String.raw`ALTER POLICY ${table}_update_own[\s\S]*?WITH CHECK \(owner_user_id = \(select auth\.uid\(\)\) AND ${talentOwnership}`,
      ));
    }
  });

  it('revokes table-wide destructive operations that bypass row-level security', () => {
    expect(migration).toMatch(/REVOKE\s+(?:DELETE,\s*TRUNCATE|TRUNCATE,\s*DELETE|TRUNCATE)\s+ON[\s\S]*?FROM anon, authenticated, levav_app;/);
  });

  it('removes every DELETE/ALL policy and replaces service access with explicit safe operations', () => {
    for (const table of [
      'profile_experiences',
      'profile_education',
      'profile_projects',
      'profile_certifications',
      'profile_links',
    ]) {
      expect(hardening).toContain(`DROP POLICY "${table}_delete_own"`);
      expect(hardening).toContain(`DROP POLICY "${table}_service_all"`);
      expect(hardening).toContain(`CREATE POLICY "${table}_service_select"`);
      expect(hardening).toContain(`CREATE POLICY "${table}_service_insert"`);
      expect(hardening).toContain(`CREATE POLICY "${table}_service_update"`);
    }
    expect(hardening).not.toMatch(/CREATE POLICY[^;]+FOR (?:DELETE|ALL)/);
  });
});
