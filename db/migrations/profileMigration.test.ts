import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const migration = readFileSync(resolve('db/migrations/0008_professional_profile.sql'), 'utf8');
const rollback = readFileSync(resolve('db/rollbacks/0008_professional_profile.sql'), 'utf8');

describe('professional profile migration', () => {
  it('creates separate self-declared profile item tables with RLS', () => {
    for (const table of [
      'profile_experiences',
      'profile_education',
      'profile_projects',
      'profile_certifications',
      'profile_links',
    ]) {
      expect(migration).toContain(`CREATE TABLE "${table}"`);
      expect(migration).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      expect(migration).toContain('"claim_state" "profile_claim_state" DEFAULT \'self_declared\' NOT NULL');
    }
  });

  it('defaults every profile and section to private', () => {
    expect(migration.match(/ADD COLUMN "(?:profile|basics|experience|education|projects|certifications|links)_visibility" "profile_visibility" DEFAULT 'private' NOT NULL/g)).toHaveLength(7);
  });

  it('preserves legacy category text and maps only exact active taxonomy roles', () => {
    expect(migration).toContain('"self_described_title" = COALESCE');
    expect(migration).toContain('lower(role."name") = lower(talent."category")');
    expect(migration).toContain('DROP COLUMN "category"');
    expect(rollback).toContain('ADD COLUMN IF NOT EXISTS "category"');
  });

  it('leaves newly added nullable fields null for existing profiles', () => {
    expect(migration).not.toContain('"about" = COALESCE');
    for (const column of ['headline', 'about', 'photo_key', 'cover_image_key']) {
      expect(migration).toContain(`ADD COLUMN "${column}"`);
      expect(migration).not.toMatch(new RegExp(`ADD COLUMN "${column}"[^;]+DEFAULT`));
    }
  });

  it('does not grant deletion and has a complete rollback', () => {
    expect(migration).toContain('REVOKE DELETE, TRUNCATE ON');
    expect(migration).not.toMatch(/GRANT[^;]*DELETE/s);
    for (const table of [
      'profile_experiences',
      'profile_education',
      'profile_projects',
      'profile_certifications',
      'profile_links',
    ]) {
      expect(rollback).toContain(`DROP TABLE IF EXISTS "${table}"`);
    }
  });

  it('binds Data API inserts to the owner talent and provisions private image storage', () => {
    expect(migration.match(/ALTER POLICY profile_\w+_insert_own/g)).toHaveLength(5);
    expect(migration.match(/t\.user_id = \(select auth\.uid\(\)\)/g)?.length).toBeGreaterThanOrEqual(15);
    expect(migration).toContain("VALUES ('profile-images', 'profile-images', false, 5242880");
    expect(migration).toContain("ARRAY['image/jpeg','image/png']");
    expect(rollback).toContain('profile-images bucket is deliberately');
    expect(rollback).toContain('Storage');
  });

  it('uses a constrained definer function for service-path deletion without a table grant', () => {
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.delete_owned_profile_item');
    expect(migration).toContain("item_table NOT IN ('profile_experiences','profile_education','profile_projects','profile_certifications','profile_links')");
    expect(migration).toContain('REVOKE ALL ON FUNCTION public.delete_owned_profile_item');
    expect(rollback).toContain('DROP FUNCTION IF EXISTS public.delete_owned_profile_item');
  });
});
