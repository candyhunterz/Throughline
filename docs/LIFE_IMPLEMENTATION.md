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
- [ ] Prisma schema + migration for life models
- [ ] Scopes, auth, idempotency, pagination, size-limit helpers
- [ ] Zod schemas for all life inputs

### Services (src/lib/life)
- [ ] Domains (CRUD, reorder, archive, starter suggestions)
- [ ] Threads (CRUD, domains, history, visibility, curriculum link, proposals)
- [ ] Goals & milestones (CRUD, observations, revise/abandon history)
- [ ] Outcomes & evidence (states, dedupe, confirm/verify)
- [ ] Activities (classification, human/AI involvement)
- [ ] Life events (approximate dates, planned vs historical)
- [ ] Reflections (user vs agent, correct/dismiss)
- [ ] Reviews (structured period summaries; saved reviews)
- [ ] Timeline
- [ ] AI usage summary + allocation
- [ ] Compact agent context with change feed
- [ ] Batch ingestion
- [ ] Pending confirmations / change proposals
- [ ] Export (learning + life)

### Agent API (src/app/api/life)
- [ ] Routes for every entity with full lifecycle
- [ ] Backward compatibility of learning endpoints verified

### UI
- [ ] Navigation + Overview at `/`, learning dashboard at `/learning`
- [ ] Threads list (by domain) + thread detail
- [ ] Outcome ledger
- [ ] Timeline
- [ ] Reviews
- [ ] AI usage (optional module)
- [ ] Waiting for you (pending agent proposals)
- [ ] Settings: domains, modules, agent access tokens, privacy, export
- [ ] Empty, loading and error states; mobile; light/dark; keyboard

### Docs
- [ ] docs/API.md life endpoints
- [ ] docs/HERMES.md multi-agent guide
- [ ] docs/ARCHITECTURE.md data model + deletion/archival semantics
- [ ] Agent ingestion examples (docs/examples)
- [ ] Deployment & migration instructions
- [ ] README updated
- [ ] Screenshots with fictional data
- [ ] Implementation report

### Spec 20 browser workflows
- [ ] 1 Create a life domain and thread
- [ ] 2 Associate an existing learning curriculum
- [ ] 3 Define an optional goal and milestone
- [ ] 4 Record an activity
- [ ] 5 Record an outcome with evidence
- [ ] 6 Confirm or correct an agent-generated outcome
- [ ] 7 Add a significant life event
- [ ] 8 Write a reflection
- [ ] 9 View weekly summary
- [ ] 10 Browse historical timeline
- [ ] 11 Create a scoped agent token
- [ ] 12 Ingest an outcome through the Agent API
- [ ] 13 Retry ingestion without duplication
- [ ] 14 Export and delete personal data
- [ ] 15 Continue using the original learning functionality

### Verification
- [ ] Unit tests for services and helpers
- [ ] Postgres integration tests for life API
- [ ] `npm test`, `tsc --noEmit`, `npm run lint`, `npm run build`
- [ ] Browser screenshots reviewed (desktop + mobile, light + dark)
- [ ] Security review
- [ ] Independent design critique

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

(Append as work proceeds.)
