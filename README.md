# Throughline

**A life remembered, not a life scored.**

Throughline is a personal life continuity platform. It keeps a durable, private record of what a person carries through life (threads), what came of it (outcomes), what happened (life events), what they did (activities) and what they think about it (reflections and reviews). It is a normal authenticated Next.js web app with a UI, and it exposes the same record through a scoped Agent API so the assistants a person trusts can read context and report what they saw.

Learning is a first-class module inside Throughline: curriculums, phases, topics, notes, time logs, weekly summaries and the original learning Agent API all keep working unchanged.

## Product Philosophy

Throughline exists to preserve continuity without creating pressure.

A thread can start as casual curiosity, become a small sprint, pause, shrink, resume, rest for a year or end without guilt. The life record has no streaks, scores or leaderboards. Quiet periods are normal and are reported as quiet, not as failure. The goal is to remember, so a person (and the agents they authorise) can pick things up again with the context intact.

Throughline owns:

- users, authentication and user-owned API tokens with scopes
- state: life domains, threads, goals, outcomes, evidence, activities, life events, reflections, reviews and settings
- the learning module: curriculums, phases, topics, notes, time logs, progress and weekly summaries
- provenance: who recorded each fact (the person or which agent token), whether the person has confirmed it, and an audit trail of which fields changed
- privacy: visibility levels, human-only actions, export and deletion
- visualisation: the web app, plus compact context snapshots and summaries for agents

External agents own reasoning, planning, coaching, notification decisions and adaptation. Throughline is model-agnostic: it does not run a model, schedule jobs, send notifications or orchestrate agents. Any agent that can make HTTPS requests can use it, or connect over MCP at `/api/mcp` with the same tokens ([docs/MCP.md](docs/MCP.md)), and several agents can share one person's record. No third-party integrations ship with Throughline; agents bring their own data and report it through the API.

## Features

Life module:

- **Threads and domains**: anything carried through life, grouped into domains the person controls. Threads have a status (exploring, active, ongoing, paused, completed, archived), a current focus, notes, links and goals with progress.
- **Outcomes with evidence**: what came of the work, with contribution (human, collaborative, AI-assisted, AI), effort estimates, projected vs actual impact, and evidence links. Agent reports arrive as `reported`; only the person can confirm or verify them.
- **Activities and AI usage**: what was done and how much AI was involved, plus an optional AI usage view with classification and a 70/20/10 allocation comparison.
- **Life events, reflections and reviews**: things that happened, the person's own words, agent interpretations kept separate from them, and saved weekly, monthly and annual reviews.
- **Provenance and confirmation**: records agents create start as unconfirmed claims, and the person resolves them in a review queue. Agents propose changes to records the person owns instead of overwriting them.
- **Privacy**: three visibility levels. `standard`; `sensitive`, shown only to tokens with `life:sensitive`; and `private`, never returned to tokens. Life-data export and full deletion are human-only.
- **Agent-friendly API**: context snapshots with `snapshotAt`/`since` polling, weekly, monthly and annual summaries in the person's time zone, a timeline, idempotency keys, deduplication keys, optimistic concurrency, batches of up to 100 records and a consistent error envelope.

Learning module:

- curriculums with phases, topics, notes, resources and time logs
- progress, schedule and weekly summaries
- agent context and nested curriculum import with idempotency

The web app has an Overview at `/`, plus Threads, Outcomes, Timeline, Reviews, "Waiting for you" (the review queue for agent reports), AI usage (when turned on) and life settings. The learning dashboard is at `/learning`.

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

An agent authenticates with a bearer token that the person creates for it, with only the scopes it needs:

```bash
Authorization: Bearer tl_...
```

| Scope | Allows |
| --- | --- |
| `learning:read` / `learning:write` | the learning API (write implies read) |
| `life:read` / `life:write` | the life API (write implies read) |
| `life:sensitive` | also see `sensitive` life records |
| `life:reviews` | save and edit reviews |

Important life endpoints:

- `GET /api/life/context`
- `GET /api/life/summaries/{weekly|monthly|annual}`
- `GET /api/life/timeline`
- `POST /api/life/outcomes`, `/api/life/activities`, `/api/life/events`, `/api/life/reflections`, `/api/life/threads`
- `POST /api/life/batch`
- `PATCH /api/life/threads/:id` (with `propose: true` to suggest a change rather than make it)

Important learning endpoints:

- `GET /api/agent/context`
- `POST /api/agent/curriculums/import`
- `GET /api/weekly-summary`
- `POST /api/time-logs`
- `POST /api/topics/:topicId/complete`
- `POST /api/phases/:phaseId/notes`

Life creates accept an `Idempotency-Key` header (or `idempotencyKey` in the body), and nested curriculum imports accept `idempotencyKey`, so agents can retry safely without creating duplicates.

## Documentation

- [docs/API.md](docs/API.md): the full API reference, learning and life
- [docs/HERMES.md](docs/HERMES.md): guide for agents (Hermes and others) that write to Throughline
- [docs/MCP.md](docs/MCP.md): connecting agents such as Muse through the MCP endpoint
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): ownership, data model, lifecycles, provenance and privacy
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): environment, migrations, verification and rollback
- [docs/TESTING.md](docs/TESTING.md): unit tests, Postgres integration tests and migration verification
- [docs/examples/](docs/examples/README.md): curl and TypeScript examples with fictional data

## Tests

Run unit tests:

```bash
npm test
```

Run real Postgres integration tests against a disposable database:

```bash
$env:TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/throughline_test"
npm run test:integration
```

`npm run test:integration` runs the learning integration suite. [docs/TESTING.md](docs/TESTING.md) shows how to run the life integration suites and the migration verification script.

## Checks

Before shipping changes:

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

## Deployment

Back up the database, then apply migrations before or during deployment:

```bash
npx prisma migrate deploy
```

The life continuity release adds two migrations. Read [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) before deploying to a database with real data, and rehearse with `scripts/verify-migrations.sh`. Required environment variables are the same as local setup. If running integration tests in CI, provide a disposable `TEST_DATABASE_URL`.

## Project Notes

- API route handlers live under `src/app/api` (life routes under `src/app/api/life`).
- API helpers (auth, scopes, validation, errors) live under `src/lib/api`.
- Life business logic lives under `src/lib/life`.
- Learning business logic lives under `src/lib/learning`.
- Prisma schema lives in `prisma/schema.prisma`.
- Server actions call the same life services as the API, so the web UI and the API follow the same rules.
