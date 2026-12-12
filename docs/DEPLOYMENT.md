# Deployment

How to deploy Throughline, including the two migrations dated 2026-12-12 that add the life continuity schema. Read the whole page before deploying to a database that holds real data.

## Environment variables

| Variable | Needed by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | App and Prisma CLI | Postgres connection string. The app connects through `@prisma/adapter-pg` (`src/lib/prisma.ts`); `prisma migrate` reads it through `prisma.config.ts`. |
| `AUTH_SECRET` | App | Auth.js secret for signing session tokens. Generate with `openssl rand -base64 32`. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | App | Google OAuth client for sign-in (the only provider configured in `src/lib/auth.config.ts`). |
| `DIRECT_DATABASE_URL` | Production build only (optional) | Direct (non-pooled) connection string. `scripts/vercel-migrate.mjs` uses it in place of `DATABASE_URL` when set; set it when `DATABASE_URL` goes through a connection pooler that `prisma migrate` cannot use. |
| `TEST_DATABASE_URL` | Tests only | Disposable database for the Postgres integration tests. Never set in production. |
| `MIGRATION_CHECK_DATABASE_URL` | `scripts/verify-migrations.sh` only | Disposable database the script **drops and recreates**. |
| `BASE_REF` | `scripts/verify-migrations.sh` only | Git ref holding the pre-life schema and migrations (default `origin/master`). |

Notes:

- `.env.example` also lists `DIRECT_URL`. Nothing in the code or `prisma.config.ts` reads it today; setting it is harmless and has no effect.
- Auth.js has its own optional settings (for example `AUTH_URL`, or `AUTH_TRUST_HOST` when running behind a reverse proxy on a host that Auth.js does not detect). Throughline does not read them itself; see the Auth.js documentation for your host.
- There are no API keys for model providers or third-party services: Throughline makes no outbound calls.
- Keep `.env` out of version control (it is in `.gitignore`).

## Deploying safely

### 1. Back up the database first

Take a full backup and confirm you can restore it, for example:

```bash
pg_dump --format=custom --no-owner --file=throughline-$(date -u +%Y%m%dT%H%MZ).dump "$DATABASE_URL"
```

Managed Postgres providers' point-in-time snapshots work too. Do this before every deploy that includes migrations.

### 2. Check the migration state

```bash
npx prisma migrate status
```

Expected before this release: the four earlier migrations (`20260207061221_init`, `20260207064305_add_pinned_tags_dependencies`, `20260515000000_add_api_tokens`, `20260515001000_add_agent_requests`) are applied and the two new ones are pending.

If the database has no `_prisma_migrations` table at all (it was built only with `prisma db push`), stop: `migrate deploy` would try to run the initial migration against existing tables. Baseline it first by marking the already-present migrations as applied with `npx prisma migrate resolve --applied <migration>`, after checking that the schema really contains what each of them creates. Do not run `prisma db push` against production as part of this deploy.

### 3. Optionally rehearse on a copy

Restore the backup into a disposable database and run steps 4 and 6 there first. `scripts/verify-migrations.sh` (below) automates a rehearsal against fictional data.

### 4. Apply migrations

```bash
npx prisma migrate deploy
```

Run it with the production `DATABASE_URL`, before or as part of starting the new build. `npm install` runs `prisma generate` (postinstall), so the client matches the schema.

**On Vercel this step runs automatically.** `npm run build` starts with `scripts/vercel-migrate.mjs`, which applies pending migrations only when `VERCEL_ENV` is `production` (preview and local builds skip it, so a pull request preview never migrates the live database). Before it changes anything it reads `_prisma_migrations` and stops the build when the table is missing (baseline first, see step 2), when a migration is recorded as failed, or when a pending migration is older than the newest applied one. A stopped build leaves the current deployment live. Because migrations only add tables and columns, a migration that succeeds followed by a build that fails is also safe: the previous build keeps working against the migrated database. Steps 1 and 2 still apply before merging a release with migrations.

### 5. Deploy the application

Build and start as usual (`npm run build`, `npm run start`, or your host's equivalent).

## What the two new migrations do

### `20261212000000_baseline_social_features`

Some social and learning features (friendships, invites, the friend activity feed, kudos, achievements, share links, a weekly days goal) existed in `schema.prisma` but were never captured in a migration; production databases most likely got them through `prisma db push`. This migration captures them so a fresh install and an existing database end up identical.

Every statement is guarded, so it is a no-op where the objects already exist and creates them where they do not:

- `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` for `Curriculum.friendVisible`, `Curriculum.shareToken` and `User.weeklyDaysGoal`
- `CREATE TABLE IF NOT EXISTS` for `Achievement`, `Friendship`, `FriendInvite`, `Activity` (the friend feed) and `Kudos`
- `CREATE [UNIQUE] INDEX IF NOT EXISTS` for their indexes
- Foreign keys added inside `DO $$ ... IF NOT EXISTS (SELECT 1 FROM pg_constraint ...)` blocks

Nothing is dropped, renamed or altered in type.

### `20261212000100_life_continuity`

Purely additive:

- `User.timeZone` (`TEXT NOT NULL DEFAULT 'UTC'`): every existing user gets `UTC`.
- `AgentRequest.resourceKey` (nullable `TEXT`): idempotency records for string-id life records. Existing learning-import idempotency rows are untouched.
- New tables: `LifeSettings`, `LifeDomain`, `LifeThread`, `LifeThreadDomain`, `LifeGoal`, `LifeGoalObservation`, `LifeOutcome`, `LifeOutcomeThread`, `LifeOutcomeDomain`, `LifeEvidence`, `LifeActivity`, `LifeActivityThread`, `LifeActivityOutcome`, `LifeEvent`, `LifeEventThread`, `LifeEventDomain`, `LifeReflection`, `LifeReview`, `LifeChangeProposal`, `LifeChange`, with their indexes and foreign keys (cascading from `User`; `LifeThread.curriculumId` sets null when a curriculum is deleted).

Unlike the baseline, these statements are not guarded: they expect the life tables not to exist yet. If a database already has them (for example from a `db push` of this branch), `migrate deploy` fails without changing data; restore from backup or reconcile by hand rather than forcing it.

## Verifying the migrations with `scripts/verify-migrations.sh`

The script proves, on a disposable database, that existing data survives and that the result matches `schema.prisma`:

- **Scenario A (drifted production)**: applies the pre-life migrations from `BASE_REF`, then pushes the pre-life schema on top (recreating the social tables that only ever existed through `db push`), loads fictional learning and social rows from `scripts/fixtures/legacy-learning-data.sql`, runs `prisma migrate deploy` with the new migrations, and checks that row counts are unchanged, every user has `timeZone = 'UTC'`, topic data is intact and there is no schema drift.
- **Scenario B (fresh install)**: all migrations from scratch must match `schema.prisma`.

Requirements: `psql` on the `PATH`, a Postgres role that can drop and create databases (the script connects to the `postgres` database on the same server to do so), `git` with `BASE_REF` available, and `npm install` already run.

```bash
MIGRATION_CHECK_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/throughline_migcheck \
BASE_REF=master \
  scripts/verify-migrations.sh
```

`BASE_REF` defaults to `origin/master`; set it to whichever ref holds the pre-life schema in your clone. **The database named in `MIGRATION_CHECK_DATABASE_URL` is dropped and recreated.** Point it only at a throwaway local database, never at development, staging or production data. The script works in a temporary `.migration-check.*` directory inside the repository and removes it on exit.

## Rollback

- **Application only**: because both migrations only add columns (with defaults or nullable) and tables, the previous build keeps working against the migrated database. Rolling back the code is usually enough to undo a bad release.
- **Database**: there are no down migrations. To return the schema to its previous state, restore the backup taken in step 1. Anything written after the deploy (including life data and learning changes) is lost, so export what you need first (the person can export life data from a signed-in session with `GET /api/life/export`).
- Do not hand-drop life tables on a live database; if you must, take another backup first and remove the corresponding rows from `_prisma_migrations` so that a later `migrate deploy` is consistent.

## Post-deploy checks

1. `npx prisma migrate status` reports the database is up to date.
2. `GET /api/health` returns `{"ok": true, ...}`.
3. Sign in; the learning pages and existing curriculums load as before.
4. An existing learning token still works: `GET /api/agent/context` with `Authorization: Bearer ...`.
5. Create a token with `life:read` from a signed-in session and call `GET /api/life/context`; expect `200` and a `timeZone` of `UTC` for existing users.
6. With that read-only token, a write such as `POST /api/life/outcomes` returns `403`, and `GET /api/life/export` returns `403`.
7. Check the logs for `[api] unexpected error` lines (they contain only an error name and code).

## Time zones after deploying

`User.timeZone` defaults to `UTC` for every existing and new user. Weekly, monthly and annual summaries, AI usage periods, timeline year filters and default review periods all use it, so until a person sets their own zone their weeks start at Monday 00:00 UTC. Ask people to set their time zone in Settings. Through the API, from a signed-in session:

```bash
curl -X PATCH https://<throughline-host>/api/life/settings \
  -H "Content-Type: application/json" \
  -b "authjs.session-token=..." \
  -d '{"timeZone":"America/Vancouver"}'
```

Tokens cannot change settings. The learning `GET /api/weekly-summary` is unchanged and still uses the server's week.
