#!/bin/sh
# Applies the migrations to a throwaway supabase/postgres container and runs
# the pgTAP tests. Needs a running Docker daemon; installs nothing.
#   DB_IMAGE  image to use (default below)
#   KEEP=1    leave the container running afterwards
set -u
cd "$(dirname "$0")/.." || exit 1

IMAGE="${DB_IMAGE:-supabase/postgres:15.8.1.085}"
NAME="sf-db-test-$$"
FAILED=0

run_psql() { docker exec -i "$NAME" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }

cleanup() {
  if [ "${KEEP:-0}" != "1" ]; then docker rm -f "$NAME" >/dev/null 2>&1; fi
}
trap cleanup EXIT

docker run -d --name "$NAME" -e POSTGRES_PASSWORD=postgres "$IMAGE" >/dev/null || exit 1

echo "waiting for postgres..."
i=0
until docker exec "$NAME" pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1 \
  && run_psql -c 'select 1' >/dev/null 2>&1; do
  i=$((i + 1)); [ "$i" -gt 90 ] && { echo "postgres did not start"; docker logs "$NAME" | tail -20; exit 1; }
  sleep 2
done

apply() { echo "apply $1"; run_psql < "$1" || FAILED=1; }

for f in supabase/migrations/*.sql; do apply "$f"; done
echo "--- second pass over the plain migrations (idempotency) ---"
for f in supabase/migrations/*.sql; do
  case "$f" in *_auth_link.sql|*_supabase.sql) continue ;; esac
  apply "$f"
done
echo "--- second pass over the Supabase-only migrations ---"
apply supabase/migrations/20261120000300_auth_link.sql
apply supabase/migrations/20261122000100_erasure_auth_link.sql
apply supabase/migrations/20261124000100_record_consents_auth_link.sql
apply supabase/migrations/20261123000000_erasure_schedule_supabase.sql
apply supabase/seed.sql
echo "--- seed again ---"
apply supabase/seed.sql

run_psql -c 'create extension if not exists pgtap with schema extensions' || run_psql -c 'create extension if not exists pgtap' || FAILED=1

for t in supabase/tests/*.test.sql; do
  echo "--- $t ---"
  out=$(docker exec -i "$NAME" psql -U postgres -d postgres -X -q -t -A -v ON_ERROR_STOP=0 < "$t" 2>&1)
  echo "$out"
  if echo "$out" | grep -E '^(not ok|# Looks like|ERROR)' >/dev/null; then FAILED=1; fi
  if ! echo "$out" | grep -E '^1\.\.[0-9]+' >/dev/null; then FAILED=1; fi
done

# The plain migrations on a database that already has Directus's `sites`.
echo "=== directus_like: plain migrations over an existing Directus sites table ==="
docker exec -i "$NAME" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c 'create database directus_like' || FAILED=1
run_dl() { docker exec -i "$NAME" psql -U postgres -d directus_like -X -q -v ON_ERROR_STOP=1 "$@"; }
run_dl <<'SQL' || FAILED=1
create table sites (
  id uuid primary key default gen_random_uuid(),
  slug varchar(255) not null unique,
  domain varchar(255) not null unique,
  name varchar(255) not null,
  theme json,
  created_at timestamptz not null default current_timestamp,
  updated_at timestamptz not null default current_timestamp
);
insert into sites (slug, domain, name) values ('path-marketplace', 'path.example', 'Path Marketplace');
SQL
for pass in 1 2; do
  echo "--- directus_like, pass $pass ---"
  for f in supabase/migrations/*.sql; do
    case "$f" in *_auth_link.sql|*_supabase.sql) continue ;; esac
    echo "apply $f"; run_dl < "$f" || FAILED=1
  done
  echo "apply supabase/seed.sql"; run_dl < supabase/seed.sql || FAILED=1
done
run_dl -c 'create extension if not exists pgtap' || FAILED=1
for t in supabase/tests-directus/*.test.sql; do
  echo "--- $t ---"
  out=$(docker exec -i "$NAME" psql -U postgres -d directus_like -X -q -t -A -v ON_ERROR_STOP=0 < "$t" 2>&1)
  echo "$out"
  if echo "$out" | grep -E '^(not ok|# Looks like|ERROR)' >/dev/null; then FAILED=1; fi
  if ! echo "$out" | grep -E '^1\.\.[0-9]+' >/dev/null; then FAILED=1; fi
done

if [ "$FAILED" = "0" ]; then echo "ALL OK"; else echo "FAILED"; fi
exit "$FAILED"
