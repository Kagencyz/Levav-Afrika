import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const migration = readFileSync(resolve('db/migrations/0000_levav_app_role.sql'), 'utf8');
const executableSql = migration.replace(/--.*$/gm, '');

describe('levav_app role bootstrap', () => {
  it('creates a missing restricted role without a managed-PG17 ALTER ROLE failure', () => {
    expect(migration).toContain('create role levav_app with login noinherit nocreatedb nocreaterole nosuperuser noreplication nobypassrls');
    expect(executableSql).not.toMatch(/^\s*alter role levav_app/gim);
    expect(executableSql).not.toMatch(/password\s+/i);
  });
});
