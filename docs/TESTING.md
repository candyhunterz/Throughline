# Testing

Tests use Vitest (`vitest.config.ts`, Node environment, `@/` mapped to `src/`). Test files sit next to the code they test.

| Kind | Pattern | Needs a database |
| --- | --- | --- |
| Unit | `*.test.ts` | No: Prisma is mocked where needed |
| Postgres integration | `*.integration.test.ts` | Yes: skipped unless `TEST_DATABASE_URL` is set |
| Migration verification | `scripts/verify-migrations.sh` | Yes: a database it may drop and recreate |

All test data is fictional (for example emails under `example.test` or `throughline.integration.test`).

## Unit Tests

Run the normal test suite:

```bash
npm test
```

These tests mock Prisma where appropriate and do not require a database.

Layout:

- `src/lib/learning/*.test.ts`: learning services and validation.
- `src/lib/api/*.test.ts`: auth (session vs bearer token), scopes and request validation helpers shared by both APIs.
- `src/lib/life/*.test.ts`: life services and helpers, for example actors and visibility (`actor.ts`), the route wrapper and same-origin guard (`http.ts`), period bounds and time zones (`time.ts`), summaries and AI-usage arithmetic (`insights.ts`), threads and goal progress (`threads.ts`), and input validation (`validation.ts`).
- `src/components/life/*.test.ts`: pure UI helpers such as formatting and safe Markdown rendering.

Run only the life-related unit tests:

```bash
npx vitest run src/lib/life src/components/life src/lib/api
```

Run one file, or watch while editing:

```bash
npx vitest run src/lib/life/time.test.ts
npx vitest src/lib/life
```

## Real Postgres Integration Tests

Hermes-critical integration tests live in `*.integration.test.ts` files. They are skipped unless `TEST_DATABASE_URL` is set.

Use a dedicated disposable Postgres database. Do not point `TEST_DATABASE_URL` at development, staging, or production data.

Example (Windows `cmd`):

```bash
set TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/throughline_test
npm run test:integration
```

On PowerShell:

```powershell
$env:TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/throughline_test"
npm run test:integration
```

On macOS or Linux shells:

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/throughline_test npm run test:integration
```

`npm run test:integration` runs the learning integration file (`src/lib/learning/agent-api.integration.test.ts`). Life integration suites live beside the life services as `src/lib/life/*.integration.test.ts`. To run every integration suite, filter by file name:

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/throughline_test \
  npx vitest run integration.test
```

When `TEST_DATABASE_URL` is set, `npm test` also runs the integration suites, and Vitest runs test files one at a time (`fileParallelism` is off) because the suites share one database and apply migrations.

The integration suites:

- run `prisma migrate deploy` against `TEST_DATABASE_URL`
- create test users with fictional emails (the learning suite uses `throughline.integration.test`)
- delete those test users before and after each run, relying on Prisma cascade behavior (which also removes their life data)
- exercise the real Prisma client and real Postgres constraints

Covered Hermes-critical learning paths:

- nested import transaction rollback
- ownership isolation across users
- bearer token auth
- topic completion phase status updates
- time log phase/curriculum validation
- weekly summary date windows
- compact agent context snapshots

Life integration suites are the place for behaviour that only a real database shows: owner isolation, visibility filtering for tokens, idempotent replays and `409` conflicts, `dedupeKey`/`externalId` deduplication on unique indexes, optimistic version checks, proposals going stale, batch all-or-nothing rollback, and deletion removing audit rows.

## Migration Verification

`scripts/verify-migrations.sh` checks the two 2026-12-12 migrations against a drifted, production-like database with fictional learning and social data, and against a fresh install. See [DEPLOYMENT.md](DEPLOYMENT.md#verifying-the-migrations-with-scriptsverify-migrationssh) for what it checks.

```bash
MIGRATION_CHECK_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/throughline_migcheck \
BASE_REF=master \
  scripts/verify-migrations.sh
```

It needs `psql`, permission to drop and create databases, and a git ref (`BASE_REF`, default `origin/master`) holding the pre-life schema. **It drops and recreates the database in `MIGRATION_CHECK_DATABASE_URL`**: use a throwaway local database only.

## Browser end-to-end tests

Playwright drives the real app in Chromium through fifteen life workflows (`e2e/life.spec.ts`), from creating a domain to exporting and deleting all life data, plus a screenshot tour (`e2e/screenshots.spec.ts`). A `mobile` project (Pixel 7) reruns the tests tagged `@smoke`.

Prerequisites, on your own machine:

- A browser for Playwright: `npx playwright install chromium`.
- A disposable Postgres database in `E2E_DATABASE_URL` (in the shell or `.env`). The suite runs `prisma migrate deploy` against it, creates and deletes data in it, and refuses to start when it is unset or names the same database as `DATABASE_URL`.

```bash
createdb throughline_e2e
export E2E_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/throughline_e2e

npm run test:e2e                 # every project: workflows, mobile smoke, screenshots
npx playwright test --project=chromium   # the workflows on desktop only
npm run test:e2e:screenshots     # only the screenshot tour
npx playwright test --list       # list the tests; needs no browser or database
```

Without `E2E_BASE_URL` the suite runs `npm run build` and starts the app with `next start` on port 3100, pointed at `E2E_DATABASE_URL` (it never reuses a server that is already running). To test a server you started yourself, set `E2E_BASE_URL`; that server must use `E2E_DATABASE_URL` and the same `AUTH_SECRET` as the test run.

The tests never use real accounts or Google sign-in. Each test creates its own fictional user (Ada Example, `e2e-ada+…@throughline.e2e.test`, America/Los_Angeles) and signs in by minting an Auth.js session cookie with `AUTH_SECRET` (a fixed test value when `AUTH_SECRET` is unset). Agent calls use tokens created in Settings, as a person would. Users are deleted after each test, and cleanup only ever touches emails ending in `@throughline.e2e.test`. All seeded data is invented.

Screenshots of Overview, Threads, a thread, Outcomes, Timeline, Reviews (weekly and annual), Waiting for you, AI usage and Settings, in light and dark, plus Overview and a thread at mobile width, are saved to `e2e/screenshots/` (kept in git for design review). The HTML report goes to `playwright-report/` and per-test results, traces and screenshots to `test-results/`; both are git-ignored.

## Before Shipping

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

`tsc` and `lint` also cover the TypeScript examples in `docs/examples/`, because `tsconfig.json` includes every `.ts` file in the repository.
