#!/usr/bin/env bash
# Applies every migration to a throwaway Postgres database with minimal
# Supabase stubs (auth schema, anon/authenticated roles), then runs the jobs
# integration tests as the restricted levav_app role.
#
# Usage: PGADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres scripts/jobs-db-test.sh
set -euo pipefail

ADMIN_BASE="${PGADMIN_URL:?Set PGADMIN_URL to a superuser connection string}"
DB_NAME="levav_jobs_it"
APP_PASSWORD="levav_it_password"

psql "$ADMIN_BASE" -v ON_ERROR_STOP=1 -q -c "drop database if exists $DB_NAME" -c "create database $DB_NAME"
DB_URL="$(echo "$ADMIN_BASE" | sed -E "s#/[^/?]+(\?|$)#/$DB_NAME\1#")"

psql "$DB_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql as $f$ select null::uuid $f$;
-- Like Supabase: new tables in public are granted to anon and authenticated by
-- default, so every migration must revoke what it does not mean to share.
alter default privileges in schema public grant all on tables to anon, authenticated;
SQL

for migration in db/migrations/0*.sql; do
  sed 's/--> statement-breakpoint//' "$migration" | psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f -
done
psql "$DB_URL" -v ON_ERROR_STOP=1 -q -c "alter role levav_app password '$APP_PASSWORD'"

APP_URL="$(echo "$DB_URL" | sed -E "s#//[^@]+@#//levav_app:$APP_PASSWORD@#")"
psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$(dirname "$0")/jobs-db-test-age-trigger.sql"
JOBS_IT_ADMIN_URL="$DB_URL" JOBS_IT_DATABASE_URL="$APP_URL" npx vitest run --testTimeout=20000 --no-file-parallelism server/routes/jobs.integration.test.ts server/routes/talent.integration.test.ts server/lib/evidence/pipeline.integration.test.ts server/routes/dashboard.integration.test.ts server/routes/cvImport.integration.test.ts server/routes/admin.integration.test.ts server/routes/scout.integration.test.ts server/lib/scout/freshness.integration.test.ts server/lib/scout/morning.integration.test.ts server/lib/myMatches.integration.test.ts server/routes/aiMatches.integration.test.ts server/routes/pledge.integration.test.ts server/lib/payments/service.integration.test.ts server/routes/quickwork.integration.test.ts server/routes/photo.integration.test.ts server/routes/quickworkBooking.integration.test.ts server/routes/ageGate.integration.test.ts server/lib/levav28/attempts.integration.test.ts server/routes/levav28.integration.test.ts server/routes/levav28Weeks.integration.test.ts server/routes/levav28Coach.integration.test.ts server/routes/alerts.integration.test.ts server/routes/applications.integration.test.ts server/routes/cv.integration.test.ts server/routes/certificates.integration.test.ts server/routes/jobAlerts.integration.test.ts server/lib/authLimit.integration.test.ts server/routes/quickworkOffers.integration.test.ts server/routes/quickworkShowcase.integration.test.ts server/lib/scout/details.integration.test.ts
