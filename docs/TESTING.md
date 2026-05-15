# Testing

## Unit Tests

Run the normal test suite:

```bash
npm test
```

These tests mock Prisma where appropriate and do not require a database.

## Real Postgres Integration Tests

Hermes-critical integration tests live in `*.integration.test.ts` files. They are skipped unless `TEST_DATABASE_URL` is set.

Use a dedicated disposable Postgres database. Do not point `TEST_DATABASE_URL` at development, staging, or production data.

Example:

```bash
set TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/throughline_test
npm run test:integration
```

On PowerShell:

```powershell
$env:TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/throughline_test"
npm run test:integration
```

The integration suite:

- runs `prisma migrate deploy` against `TEST_DATABASE_URL`
- creates test users with emails under `throughline.integration.test`
- deletes those test users before and after each run, relying on Prisma cascade behavior
- exercises the real Prisma client and real Postgres constraints

Covered Hermes-critical paths:

- nested import transaction rollback
- ownership isolation across users
- bearer token auth
- topic completion phase status updates
- time log phase/curriculum validation
- weekly summary date windows
- compact agent context snapshots

