# Throughline

Throughline is an API-first learning-state backend for human + agent learning workflows. It remains a normal authenticated Next.js web app with a UI, while also exposing a scoped Agent API that an external orchestrating agent can use as a persistent learning-state backend.

## Product Philosophy

Throughline exists to preserve continuity without creating pressure.

A learning thread can start as casual curiosity, become a small sprint, pause, shrink, resume, or disappear without guilt. The goal is not accountability theater or a giant curriculum for every passing interest. The goal is low-pressure continuity: keeping useful context warm only when that reduces mental load.

Throughline stores durable learning state. The orchestrating agent layer interprets intent, recommends next steps, decides whether an interest is worth persisting, adapts stale or changing threads, and chooses whether to stay silent, mention something in a digest, softly nudge, or send a direct alert.

This separation is deliberate. Throughline should remain replaceable infrastructure for learning state; the agent layer should remain replaceable intelligence for coaching and orchestration.

Throughline owns:

- users and authentication
- curriculums, phases, topics, notes, and time logs
- progress and weekly summaries
- compact agent context snapshots
- user-owned API tokens for external agent access

The orchestrating agent layer owns planning, coaching, pressure management, notification decisions, and adaptation. Throughline does not implement a specific agent, cron, notifications, MCP, or planner logic.

## Stack

- Next.js App Router
- TypeScript
- Prisma
- PostgreSQL
- Auth.js / NextAuth
- Google OAuth
- Zod
- Vitest

## Setup

Install dependencies:

```bash
npm install
```

Create `.env` from `.env.example` and set:

```bash
DATABASE_URL="postgresql://..."
AUTH_SECRET="..."
AUTH_GOOGLE_ID="..."
AUTH_GOOGLE_SECRET="..."
```

Apply migrations:

```bash
npx prisma migrate deploy
```

Generate Prisma client:

```bash
npx prisma generate
```

Run the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Agent API

The Agent API is documented in:

- [docs/API.md](docs/API.md)
- [docs/HERMES.md](docs/HERMES.md) for the current Hermes integration

An orchestrating agent can authenticate with a user-owned bearer token:

```bash
Authorization: Bearer ***
```

Important endpoints:

- `GET /api/agent/context`
- `POST /api/agent/curriculums/import`
- `GET /api/weekly-summary`
- `POST /api/time-logs`
- `POST /api/topics/:topicId/complete`
- `POST /api/phases/:phaseId/notes`

Nested curriculum imports support `idempotencyKey` so Hermes can safely retry without creating duplicate curriculums.

## Tests

Run unit tests:

```bash
npm test
```

Run real Postgres integration tests:

```bash
$env:TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/throughline_test"
npm run test:integration
```

Integration setup is documented in [docs/TESTING.md](docs/TESTING.md).

## Checks

Before shipping changes:

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

## Deployment

For deployed environments, apply migrations before or during deployment:

```bash
npx prisma migrate deploy
```

Required environment variables are the same as local setup. If running integration tests in CI, provide a disposable `TEST_DATABASE_URL`.

## Project Notes

- API route handlers live under `src/app/api`.
- API helpers live under `src/lib/api`.
- Learning business logic lives under `src/lib/learning`.
- Prisma schema lives in `prisma/schema.prisma`.
- Existing web UI and server actions remain intact.
