# Life Continuity — Implementation Plan & Checklist

This file tracks the evolution of Throughline from a learning-state backend into a
personal life continuity platform. It exists so work can resume cleanly after an
interruption. Keep it current: tick items as they land and record trade-offs.

Product philosophy: **A life remembered, not a life scored.**

## Status of the source spec

The full spec (sections 1–23) has been received. Section 22 gives the product acceptance
criteria and section 20 lists the 15 browser workflows to verify; both are tracked below.
Section 23: no pushing to the default branch, no public deploy, no production database
changes without explicit authorization. Work lands on `feat/life-continuity` as a PR.

- [x] Section 17+ of the spec received and reconciled

## Architecture decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Stack | Keep Next.js App Router, TypeScript, Prisma 7, Postgres, Auth.js, Zod | Spec section 3; no compelling reason to change |
| IDs for new models | `cuid()` strings | Long-lived data, safe to expose to agents, no enumeration |
| Learning vs life | Curriculums stay as-is; a `LifeThread` may link to one curriculum (`curriculumId`) | Spec section 5: don't force learning into the generic abstraction |
| Name clash | The friend feed already owns the `Activity` model, so life activities are `LifeActivity` | Avoid breaking social features |
| Visibility | One `visibility` field on threads, outcomes, events, reflections, reviews: `standard` (agents with `life:read`), `sensitive` (agents need `life:sensitive`), `private` (never returned to API tokens) | Private by default for anything marked; one mental model |
| Agent claims | Agent-created outcomes start `reported`; agent-created threads/events start `proposed`; agent reflections are `authorType=agent`. Only a browser session (the human) can confirm or verify | Spec 7, 11, 16: AI claims never auto-verify |
| Important agent edits | Agent PATCHes to important thread fields (title, type, status, visibility, motivation, domains) become a `ChangeProposal` the human accepts or rejects; routine fields (current focus, notes, links) apply directly with provenance | Spec 16: propose without confirming |
| Idempotency | Generalize `AgentRequest` with a string `resourceKey`; every agent POST accepts `idempotencyKey` (body) or `Idempotency-Key` header | Spec 14; retry-safe writes |
| Deduplication | Optional `dedupeKey` per user on outcomes, events, activities (unique). A second report with the same key returns the existing record (`deduplicated: true`) and logs a corroboration. Same-title-same-week matches are returned as `possibleDuplicates` but never auto-merged | Spec 7, 16 |
| Concurrency | Integer `version` on mutable life records; PATCH accepts `expectedVersion` (or `If-Match`) and returns `409 CONFLICT` on mismatch | Spec 14 |
| Audit | `LifeChange` rows for every create/update/delete/confirm, with actor type, token id, and agent label | Spec 3, 16 provenance & auditability |
| Pagination | Cursor pagination (`cursor`, `limit` ≤ 100, response `nextCursor`) | Spec 14 |
| Size limits | JSON bodies capped at 256 KB (batch 1 MB) | Spec 14 |
| Scopes | Existing `learning:read`/`learning:write` unchanged. New `life:read`, `life:write` (implies read), `life:sensitive` (read sensitive-visibility records), `life:reviews` (save agent-generated reviews) | Spec 14 |
| Reviews | Throughline returns structured period summaries; agents write narratives and save them via `POST /api/life/reviews`. Humans write their own too | Spec 12 |
| AI usage | Optional module, off by default. Allocation 70/20/10 is a disableable, editable reflection, enjoyment excluded. Human minutes, AI runtime, tokens are separate fields; unknown stays null | Spec 8 |
| Routing | `/` becomes the calm life Overview; the old learning dashboard moves to `/learning`. Curriculum URLs are unchanged | Spec 13 |

## Privacy & security (spec section 17)

- All life data is owner-scoped; every query filters by `userId`; cross-user access returns 404.
- Life data is never shown to friends or on public share links.
- `private` records are never returned to API tokens, including context, timeline, summaries and export.
- `sensitive` records need the `life:sensitive` scope.
- API tokens cannot confirm, verify, accept proposals, change life settings, create tokens, or export.
- Data export and full deletion of life data are browser-session only.
- No third-party calls, no LLM provider dependency, no telemetry added.
- Request bodies are size-limited and validated with Zod; strings are length-capped; URLs must be http(s).
- Deleting a user cascades all life data (Prisma `onDelete: Cascade`).
- Deleting a record also deletes its audit rows; "Delete all life data" purges every life
  table including the audit trail and idempotency records, so history never outlives a
  deletion request (spec 17).
- Audit rows store field names and actor, not payload values, so the trail holds no copy
  of personal text.
- Server error logging records error name/code only, never request bodies.
- Markdown is rendered without raw HTML; external links must be http(s) and open with
  `rel="noopener noreferrer nofollow"`.
- Friendship feed, share tokens and friend profile pages read only learning tables; life
  tables are never joined into them (audited, see Trade-offs).
- Demo/seed data, tests and screenshots use fictional people only.
- Summaries respect the user's configured time zone (`User.timeZone`, IANA name, default UTC).

## Checklist

### Foundation
- [x] Read repo, docs, schema, API, tests
- [x] Branch `feat/life-continuity`
- [x] Prisma schema + migration for life models
- [x] Scopes, auth, idempotency, pagination, size-limit helpers
- [x] Zod schemas for all life inputs

### Services (src/lib/life)
- [x] Domains (CRUD, reorder, archive, starter suggestions)
- [x] Threads (CRUD, domains, history, visibility, curriculum link, proposals)
- [x] Goals & milestones (CRUD, observations, revise/abandon history)
- [x] Outcomes & evidence (states, dedupe, confirm/verify)
- [x] Activities (classification, human/AI involvement)
- [x] Life events (approximate dates, planned vs historical)
- [x] Reflections (user vs agent, correct/dismiss)
- [x] Reviews (structured period summaries; saved reviews)
- [x] Timeline
- [x] AI usage summary + allocation
- [x] Compact agent context with change feed
- [x] Batch ingestion
- [x] Pending confirmations / change proposals
- [x] Export (life data; learning data keeps its existing export path) — see notes

### Agent API (src/app/api/life)
- [x] Routes for every entity with full lifecycle
- [x] Backward compatibility of learning endpoints verified

### UI
- [x] Navigation + Overview at `/`, learning dashboard at `/learning`
- [x] Threads list (by domain) + thread detail
- [x] Outcome ledger
- [x] Timeline
- [x] Reviews
- [x] AI usage (optional module)
- [x] Waiting for you (pending agent proposals)
- [x] Settings: domains, modules, agent access tokens, privacy, export
- [x] Empty, loading and error states; mobile; light/dark; keyboard

### Docs
- [x] docs/API.md life endpoints
- [x] docs/HERMES.md multi-agent guide
- [x] docs/ARCHITECTURE.md data model + deletion/archival semantics
- [x] Agent ingestion examples (docs/examples)
- [x] Deployment & migration instructions
- [x] README updated
- [ ] Screenshots with fictional data (spec written in `e2e/screenshots.spec.ts`; not produced, browser download blocked here)
- [x] Implementation report

### Spec 20 browser workflows

All 15 are written as Playwright tests in `e2e/life.spec.ts` (`npx playwright test --list` shows them).
They have **not been run in a real browser** yet: this build environment blocks the Chromium
download. Each was smoke-checked against the built app over HTTP instead (see report below).

- [x] 1 Create a life domain and thread
- [x] 2 Associate an existing learning curriculum
- [x] 3 Define an optional goal and milestone
- [x] 4 Record an activity
- [x] 5 Record an outcome with evidence
- [x] 6 Confirm or correct an agent-generated outcome
- [x] 7 Add a significant life event
- [x] 8 Write a reflection
- [x] 9 View weekly summary
- [x] 10 Browse historical timeline
- [x] 11 Create a scoped agent token
- [x] 12 Ingest an outcome through the Agent API
- [x] 13 Retry ingestion without duplication
- [x] 14 Export and delete personal data
- [x] 15 Continue using the original learning functionality

### Verification
- [x] Unit tests for services and helpers
- [x] Postgres integration tests for life API
- [x] `npm test`, `tsc --noEmit`, `npm run lint`, `npm run build`
- [ ] Browser screenshots reviewed (desktop + mobile, light + dark) — needs a local run
- [x] Security review
- [x] Independent design critique (architecture + UX review; findings fixed in `a721578`)

## Acceptance criteria (spec section 22) — derived checks

1. Existing learning API and UI behave as before (existing tests pass; curriculum pages unchanged).
2. A user can create, rename, reorder, recolor, archive and delete domains; no domain scores exist.
3. A thread can exist with only a title; type/status/domains/focus/milestones are optional; status changes are recorded in history.
4. Goals can be revised or abandoned without being labelled failures; percentages only appear with a numeric target.
5. An agent-reported outcome is `reported`, never `verified`, until the human confirms; duplicate reports with the same `dedupeKey` or `idempotencyKey` do not create a second record.
6. Activities and outcomes are separate; human minutes, AI runtime and tokens are separate and may be unknown.
7. Events support approximate dates and ranges; planned events are shown apart from history.
8. Agent reflections are labelled as interpretations and can be dismissed or corrected.
9. Weekly/monthly/annual summaries return structured data; reviews can be written or saved; no streaks or pressure.
10. `/api/life/context` is compact, windowed, separates facts/plans/interpretations/unconfirmed, and supports `since`.
11. Scopes are enforced; private records never reach tokens; sensitive records need `life:sensitive`.
12. Writes are validated, owner-checked, idempotent, version-checked where relevant, and size-limited.
13. The UI has Overview, Threads, Outcomes, Timeline, Reviews, Learning, AI usage, Settings, with empty/loading/error states, responsive layout, light and dark mode.

## Trade-offs and notes

- **Browser tests not run here.** The build environment blocks the Playwright Chromium
  download, so the 15 workflow tests and the screenshot spec are written but unrun. To run
  them locally: `npx playwright install chromium`, point `E2E_DATABASE_URL` at a disposable
  database, then `npm run test:e2e` and `npm run test:e2e:screenshots` (see `docs/TESTING.md`).
- **Query-parameter dates** (decided by the owner, Dec 12): `from`, `to` and `since` are read in
  the person's time zone, like body dates. A calendar `to` covers that whole day, month or year.
- **Default contribution** (decided by the owner, Dec 12): what the person records defaults to
  their own work (outcome `contribution: human`, activity `humanInvolvement: primary`); what an
  agent records defaults to `unknown`, shown as "Not recorded".
- **Export is life-only.** `GET /api/life/export` streams every life table. Learning data is
  not included in that file.
- **MCP endpoint** (added at the owner's request, Dec 12): `/api/mcp` exposes 28 tools that
  call the Life API routes with the agent's own bearer token, so it adds no access of its own.
  Bearer tokens only: no OAuth sign-in yet, so apps that connect only through OAuth cannot add
  it; agents that accept a credential (such as Muse) can. Stateless, no deletes, life only.
  Adds the `@modelcontextprotocol/sdk` dependency. See `docs/MCP.md`.
- **No integrations shipped.** Ingestion is a generic contract (batch endpoint, dedupe keys,
  examples in `docs/examples`). No calendar, GitHub, health or chat connector is built or
  implied; none of them have credentials here.
- **Migrations.** Both migrations are additive. The baseline migration is guarded so it is a
  no-op on databases that already have the social tables. `scripts/verify-migrations.sh`
  checks a fresh database and an existing-schema database. Nothing has been run against a
  production database.
- **Deliberate limits** (also in `docs/API.md` → Known gaps): a change note is kept in the
  audit summary; the Reviews module flag hides the UI but does not gate the API; idempotency
  keys are per user, not per token; `life:reviews` without `life:read` can save but not list;
  batch idempotency rows keep the JSON list of created ids until deletion.
- **Shared values and client modules.** Labels and helpers used by server pages live in plain
  modules (`shared-labels.ts`, `threads/links.ts`); importing a non-component value from a
  `"use client"` file crashes a server page at runtime, which a smoke run caught twice.
- `tsconfig.tsbuildinfo` is tracked by the repo and changes on every type check; it is left
  as it was on `master`.

## Implementation report

### What was built
- Data model: domains, threads (with history and an optional curriculum link), goals and
  milestones with observations, outcomes with evidence and corroborations, activities, life
  events, reflections, reviews, change proposals, settings, audit (`LifeChange`).
- Services in `src/lib/life` with owner checks on every reference, visibility filtering for
  tokens, idempotency, dedupe, optimistic concurrency, keyset change feed and time-zone-aware
  period summaries.
- Agent API under `/api/life` (33+ routes) with scopes `life:read`, `life:write`,
  `life:sensitive`, `life:reviews`; compact `/api/life/context`; batch ingestion; human-only
  confirm, verify, accept, settings, tokens, export and delete-all.
- UI: Overview (`/`), Threads, thread detail, Domains, Outcomes, Timeline, Reviews (weekly,
  monthly, annual), Waiting for you, AI usage (off by default), Settings, Learning
  (`/learning`, previous dashboard). Streaks and streak copy removed.
- MCP endpoint `/api/mcp` for agents that use connectors (28 tools over the Life API).
- Docs: README, `docs/API.md`, `docs/HERMES.md`, `docs/MCP.md`, `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`,
  `docs/TESTING.md`, `docs/examples/*`.

### Verification results (on this branch)
| Check | Result |
| --- | --- |
| `npx vitest run` with `TEST_DATABASE_URL` | 28 files, 299 tests passed |
| `npx vitest run` without a database | DB suites skip, unit suites pass |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run build` | compiles |
| `scripts/verify-migrations.sh` | PASS (fresh database and existing schema) |
| `npx playwright test --list` | 22 tests listed; not run (no browser) |
| Smoke run of `next start` | every page returns 200 with fictional data; two server/client boundary crashes found and fixed; API idempotent retry, same-origin guard and scopes checked |
| Security review | 1 high and several medium findings, all fixed in `a721578` |
| Architecture and UX review | findings incl. change-feed gap, timeline paging, planned events, allocation default, all fixed in `a721578` |

### Risks
- Browser workflows and visual states (mobile, dark mode) are unverified until the E2E suite
  runs on a machine with Chromium.
- Large accounts: lists are capped and paged, but no load test was run.
