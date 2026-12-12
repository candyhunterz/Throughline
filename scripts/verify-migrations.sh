#!/usr/bin/env bash
# Verifies the life-continuity migrations against representative existing learning data.
#
#   MIGRATION_CHECK_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/throughline_migcheck \
#     scripts/verify-migrations.sh
#
# The database named by MIGRATION_CHECK_DATABASE_URL is DROPPED AND RECREATED.
# Point it only at a disposable local database, never at real data.
#
# Scenario A ("drifted production"): pre-life migrations, then the pre-life schema pushed
#   on top (the social tables were created with db push, not migrations), then fictional
#   learning/social data, then the new migrations. Every pre-existing row must survive and
#   the result must match schema.prisma.
# Scenario B ("fresh install"): all migrations from scratch must match schema.prisma.
set -euo pipefail
: "${MIGRATION_CHECK_DATABASE_URL:?set MIGRATION_CHECK_DATABASE_URL to a disposable database}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d "$ROOT/.migration-check.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
DB_URL="$MIGRATION_CHECK_DATABASE_URL"
DB_NAME="${DB_URL##*/}"; DB_NAME="${DB_NAME%%\?*}"
ADMIN_URL="${DB_URL%/*}/postgres"
BASE_REF="${BASE_REF:-origin/master}"
export DATABASE_URL="$DB_URL"
cd "$ROOT"

reset_db() {
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS \"$DB_NAME\" WITH (FORCE);" -c "CREATE DATABASE \"$DB_NAME\";" >/dev/null
}
counts() {
  psql "$DB_URL" -Atc "select concat_ws(',',
    (select count(*) from \"User\"), (select count(*) from \"Curriculum\"), (select count(*) from \"Phase\"),
    (select count(*) from \"Topic\"), (select count(*) from \"Note\"), (select count(*) from \"TimeLog\"),
    (select count(*) from \"Achievement\"), (select count(*) from \"Friendship\"), (select count(*) from \"Activity\"),
    (select count(*) from \"Kudos\"), (select count(*) from \"ApiToken\"), (select count(*) from \"AgentRequest\"))"
}
drift_lines() {
  npx prisma migrate diff --from-config-datasource --to-schema "$1" --script 2>/dev/null \
    | grep -v '^Loaded' | grep -v 'empty migration' | grep -cv '^\s*$' || true
}

# Pre-life migrations and schema from the base ref
mkdir -p "$WORK/old/migrations"
git archive "$BASE_REF" prisma | tar -x -C "$WORK/old"
cat > "$WORK/prisma.config.ts" <<CONFIG
import { defineConfig } from "prisma/config";
export default defineConfig({
  schema: "$WORK/old/prisma/schema.prisma",
  migrations: { path: "$WORK/old/prisma/migrations" },
  datasource: { url: process.env["DATABASE_URL"] },
});
CONFIG

echo "== Scenario A: drifted production database with existing learning data"
reset_db
npx prisma migrate deploy --config "$WORK/prisma.config.ts" >/dev/null
npx prisma migrate diff --from-config-datasource --to-schema "$WORK/old/prisma/schema.prisma" --script 2>/dev/null \
  | grep -v '^Loaded' > "$WORK/drift.sql"
psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$WORK/drift.sql"
psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$ROOT/scripts/fixtures/legacy-learning-data.sql"
before="$(counts)"
npx prisma migrate deploy >/dev/null
after="$(counts)"
echo "  rows before: $before"
echo "  rows after:  $after"
[ "$before" = "$after" ] || { echo "FAIL: row counts changed"; exit 1; }
[ "$(psql "$DB_URL" -Atc 'select distinct "timeZone" from "User"')" = "UTC" ] || { echo "FAIL: default time zone"; exit 1; }
[ "$(psql "$DB_URL" -Atc 'select count(*) from "Topic" where completed')" = "2" ] || { echo "FAIL: topic data changed"; exit 1; }
[ "$(drift_lines prisma/schema.prisma)" = "0" ] || { echo "FAIL: schema drift after migrating"; exit 1; }
echo "PASS: existing learning and social data preserved; schema matches schema.prisma"

echo "== Scenario B: fresh install"
reset_db
npx prisma migrate deploy >/dev/null
[ "$(drift_lines prisma/schema.prisma)" = "0" ] || { echo "FAIL: fresh install drifts from schema.prisma"; exit 1; }
echo "PASS: fresh install matches schema.prisma"
