# Throughline API

Throughline remains a normal authenticated Next.js app. Its API routes expose the same state the web app uses to external agents such as Hermes.

This document has two parts:

- **Learning API (V1)**: curriculums, phases, topics, notes, time logs, weekly summary and the learning agent context. Unchanged by the life continuity work.
- **[Life API](#life-api)**: threads, goals, outcomes, evidence, activities, life events, reflections, reviews, summaries, timeline, context and the review queue, under `/api/life`.

# Learning API (V1)

## Auth

All V1 routes except `GET /api/health` require authentication.

Supported auth methods:

- Existing Auth.js/NextAuth session cookie for the web app.
- User-owned API token with `Authorization: Bearer <token>` for external agents such as Hermes.

There is no machine OAuth, MCP server, cron, or Hermes implementation in Throughline.

Learning API token scopes:

- `learning:read`: may call read endpoints such as `/api/agent/context`, `/api/curriculums`, and `/api/weekly-summary`.
- `learning:write`: may call read and mutation endpoints, including nested curriculum import, topic completion, note creation, and time logging.

Tokens may also carry the life scopes (`life:read`, `life:write`, `life:sensitive`, `life:reviews`); see [Life API scopes](#scopes). A token is created with any combination of the six scopes. If `scopes` is omitted it defaults to `["learning:read"]`.

Token management routes require a browser session. API tokens cannot create or revoke other API tokens.

Unauthenticated API requests return:

```json
{
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Authentication required"
  }
}
```

All data reads and writes are scoped to the authenticated user. Cross-user access returns `404` where practical.

## Errors

Errors use a consistent JSON envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": {}
  }
}
```

Status codes: `400` validation, `401` unauthenticated, `403` forbidden if needed, `404` missing or not owned, `500` unexpected server error. Server errors are logged and stack traces are not returned.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Public health check |
| `GET` | `/api/settings/api-tokens` | List active API tokens for current session user |
| `POST` | `/api/settings/api-tokens` | Create API token; raw token returned once |
| `DELETE` | `/api/settings/api-tokens/:id` | Revoke API token |
| `GET` | `/api/curriculums` | List owned curriculums with stats |
| `POST` | `/api/curriculums` | Create curriculum |
| `GET` | `/api/curriculums/:id` | Full curriculum detail |
| `PATCH` | `/api/curriculums/:id` | Update curriculum |
| `DELETE` | `/api/curriculums/:id` | Soft-delete by setting `status = "archived"` |
| `POST` | `/api/curriculums/:id/phases` | Create phase |
| `PATCH` | `/api/phases/:phaseId` | Update phase |
| `DELETE` | `/api/phases/:phaseId` | Delete phase; Prisma cascades topics and notes, time logs keep curriculum and null phase |
| `POST` | `/api/phases/:phaseId/topics` | Create topic |
| `PATCH` | `/api/topics/:topicId` | Update topic |
| `POST` | `/api/topics/:topicId/complete` | Mark complete/incomplete and update phase status |
| `DELETE` | `/api/topics/:topicId` | Delete topic |
| `GET` | `/api/time-logs` | List owned logs, optionally filtered |
| `POST` | `/api/time-logs` | Create learning session |
| `DELETE` | `/api/time-logs/:timeLogId` | Delete log |
| `GET` | `/api/phases/:phaseId/notes` | List notes |
| `POST` | `/api/phases/:phaseId/notes` | Create note |
| `PATCH` | `/api/notes/:noteId` | Update note |
| `DELETE` | `/api/notes/:noteId` | Delete note |
| `POST` | `/api/agent/curriculums/import` | Import nested curriculum, phases, and topics in one transaction |
| `GET` | `/api/agent/context` | Compact agent state snapshot |
| `GET` | `/api/weekly-summary` | Weekly learning summary |

## Manual Test Flow

Use a signed-in browser session or include the session cookie in curl.

To create a token from a signed-in session:

```bash
curl -X POST http://localhost:3000/api/settings/api-tokens \
  -H "Content-Type: application/json" \
  -b "authjs.session-token=..." \
  -d '{"label":"Hermes local dev","scopes":["learning:write"]}'
```

The response includes `token` only once. Store it in Hermes and send it as a bearer token:

```bash
curl -H "Authorization: Bearer tl_..." http://localhost:3000/api/agent/context
```

```bash
curl -X POST http://localhost:3000/api/curriculums \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer tl_..." \
  -d '{"name":"Make a Tiny 2D Game in Godot","weeklyHourGoal":3}'
```

```bash
curl -X POST http://localhost:3000/api/curriculums/1/phases \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer tl_..." \
  -d '{"name":"Godot Basics","weekStart":1,"weekEnd":1,"checkpoint":"Create a moving player."}'
```

```bash
curl -X POST http://localhost:3000/api/phases/1/topics \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer tl_..." \
  -d '{"name":"Install Godot and create first 2D project","estimatedHours":0.5}'
```

```bash
curl -H "Authorization: Bearer tl_..." http://localhost:3000/api/agent/context
```

```bash
curl -X POST http://localhost:3000/api/time-logs \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer tl_..." \
  -d '{"curriculumId":1,"phaseId":1,"minutes":45,"description":"Built the first scene."}'
```

```bash
curl -X POST http://localhost:3000/api/topics/1/complete \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer tl_..." \
  -d '{"completed":true}'
```

```bash
curl -H "Authorization: Bearer tl_..." http://localhost:3000/api/weekly-summary
```

## Nested Import

Hermes can create a full plan in one call:

```bash
curl -X POST http://localhost:3000/api/agent/curriculums/import \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer tl_..." \
  -d '{
    "idempotencyKey": "godot-sprint-2026-05-15",
    "curriculum": {
      "name": "Make a Tiny 2D Game in Godot",
      "description": "A 14-day project-based sprint to ship a small playable 2D game.",
      "status": "active",
      "weeklyHourGoal": 3
    },
    "phases": [
      {
        "name": "Godot Basics",
        "phaseNumber": 1,
        "weekStart": 1,
        "weekEnd": 1,
        "checkpoint": "Create a project with a player that can move in a simple 2D scene.",
        "topics": [
          { "name": "Install Godot and create first 2D project", "estimatedHours": 0.5 },
          { "name": "Learn scenes, nodes, and scripts", "estimatedHours": 1 },
          { "name": "Implement player movement", "estimatedHours": 1.5 }
        ]
      }
    ]
  }'
```

The import validates the full payload before starting a transaction. If validation or insertion fails, nothing is created.

`idempotencyKey` is optional but recommended for Hermes. The key is scoped to the authenticated user and `/api/agent/curriculums/import`.

Retry behavior:

- Same user + same key + same request body: returns the originally created curriculum.
- Same user + same key + different request body: returns `409 CONFLICT`.
- Different users may reuse the same key without colliding.
- If no key is provided, every successful request creates a new curriculum.

## Hermes Flow

User says to Hermes: "I want to learn to make a 2D game in Godot."

Hermes generates:

- Curriculum: Make a Tiny 2D Game in Godot
- Phase 1: Godot Basics
- Phase 2: Core Gameplay
- Phase 3: Polish
- Phase 4: Export/Share

Hermes calls `POST /api/agent/curriculums/import`.

On later scheduled runs, Hermes calls `GET /api/agent/context` and decides whether to suggest an optional task, stay silent, ask if the curriculum should be paused or archived, log a session, mark a topic complete, or add a note.

Throughline does not implement that decision logic. It only exposes state and mutation APIs.

## Weekly Summary

`GET /api/weekly-summary?weekStart=2026-05-11` returns the Monday-start week containing `weekStart`. `weekEnd` is exclusive.

If `weekStart` is omitted, the server timezone current week is used.

---

# Life API

The Life API stores a person's long-term life continuity: what they are pursuing (threads), what came of it (outcomes, with evidence), what they did (activities), what happened to them (life events), what they and their agents think about it (reflections) and the reviews they keep. Throughline stores and shows this state; agents do the reasoning. Nothing here scores a person.

All paths below are under `/api/life`. Behaviour described here is taken from `src/lib/life/*` and `src/app/api/life/**/route.ts`; where the two ever disagree with this document, the code wins.

## Conventions

- Bodies and responses are JSON. Send `Content-Type: application/json`.
- Life record ids are cuid strings (20-40 alphanumeric characters). A malformed id is a `400`, not a `404`.
- Dates in bodies are ISO 8601 strings parsed with JavaScript `Date`, and stored as UTC instants. A date-only string such as `"2026-11-03"` means midnight **UTC**, not midnight in the person's time zone; send a full timestamp with an offset (`"2026-11-03T18:30:00-08:00"`) when the local day matters. Only the `date` query parameter of `/summaries` and `/ai-usage` is read as a calendar day in the person's zone. Period boundaries (weekly, monthly, annual) use the person's time zone, see [Time zones](#time-zones).
- Optional text fields accept `""`, which is stored as `null`. Strings are trimmed and length-capped.
- Links (`url`, `links[].url`, `mediaLinks[].url`, `evidenceUrl`) must be `http://` or `https://`.
- Every record carries `version` (optimistic concurrency) and `source: { type, label }` (provenance). `type` is `"user"` for the person and `"agent"` for an API token.

## Authentication

Two ways to call the Life API:

| Method | Who it represents | How |
| --- | --- | --- |
| Browser session (Auth.js cookie) | The person ("human") | Signed in through the web app |
| `Authorization: Bearer tl_...` | An agent or script | A user-owned API token |

How a request is authenticated:

1. `middleware.ts` lets any `/api/*` request with an `Authorization: Bearer ...` header through to the route. Other `/api/*` requests without a session get `401 UNAUTHENTICATED` from the middleware.
2. Each route calls `requireUser(request, scope)`. A bearer token is looked up by its SHA-256 hash among non-revoked tokens (unknown or revoked: `401`, "Invalid API token"), checked for the route's scope (missing: `403`) and its `lastUsedAt` is updated. Without a bearer header the Auth.js session is used.
3. A browser session holds every scope. Business rules then branch on *who* is acting, not on scopes: some actions are reserved for the person whatever scopes a token holds (see [Human-only actions](#human-only-actions)).
4. Session writes (anything but `GET`, `HEAD`, `OPTIONS`) must be same-origin: a `Sec-Fetch-Site: cross-site` header, or an `Origin` whose host differs from `X-Forwarded-Host`/`Host`, is refused with `403`. Bearer-token requests are not affected.

Tokens are created and revoked only from a signed-in session (`/api/settings/api-tokens`, documented above). A bearer token calling those routes gets `401`, because they ignore bearer tokens. The raw token is returned once; Throughline stores only its hash.

```bash
curl -X POST http://localhost:3000/api/settings/api-tokens \
  -H "Content-Type: application/json" \
  -b "authjs.session-token=..." \
  -d '{"label":"Hermes","scopes":["life:write","life:reviews","learning:read"]}'
```

The token's `label` is the provenance shown on every record it writes, unless a request sends its own `sourceLabel`.

## Scopes

| Scope | Unlocks | Implies |
| --- | --- | --- |
| `learning:read` | Learning read endpoints; the `learning` section of `/api/life/context` | |
| `learning:write` | Learning reads and writes | `learning:read` |
| `life:read` | Every Life `GET` endpoint (except export, which is session-only); records with `standard` visibility | |
| `life:write` | Life reads plus creating, updating and deleting what agents may change | `life:read` |
| `life:sensitive` | Additionally read records marked `sensitive` | nothing |
| `life:reviews` | `POST /reviews`, `PATCH /reviews/:id`, `DELETE /reviews/:id` | nothing |

Notes:

- `life:sensitive` and `life:reviews` grant no read access on their own. Combine them with `life:read` or `life:write`. A token with only `life:reviews` can save a review but cannot read context, summaries or reviews.
- No scope ever reveals `private` records to a token.
- Least privilege: a read-only assistant needs `life:read`; an assistant that reports outcomes and writes interpretations needs `life:write`; add `life:reviews` only if it saves reviews, `life:sensitive` only if the person wants it to see sensitive records, and `learning:read` only if it should see curriculums in context.

## Visibility

Threads, outcomes, activities, life events, reflections and reviews carry `visibility`:

| Value | Session | Token without `life:sensitive` | Token with `life:sensitive` |
| --- | --- | --- | --- |
| `standard` (default) | yes | yes | yes |
| `sensitive` | yes | no | yes |
| `private` | yes | no | no |

- A record a token cannot see behaves as if it did not exist: `GET`, `PATCH` and `DELETE` return `404`, and it is left out of lists, context, summaries, timeline, AI usage and `changesSince`.
- Goals and goal evidence follow their thread's visibility. Domains have no visibility.
- Agents may choose a visibility when they create a record (including `private`, after which they can no longer read it). Only the person can *change* the visibility of a thread, outcome, event or reflection (`403` for tokens).
- Export (`GET /export`) is session-only, so private records never leave through it to a token.

Known gaps where the code does not fully apply these rules to tokens are listed in [Known gaps](#known-gaps).

## Human-only actions

These return `403 FORBIDDEN` to any API token, whatever its scopes:

- `POST /pending/resolve` (confirm, verify, dismiss, correct, accept, reject)
- `GET /export` and `DELETE /data`
- `PATCH /settings` (including the time zone)
- `PATCH /domains/:id`, `DELETE /domains/:id`, `POST /domains/reorder`, `POST /domains/seed` (agents may create a domain)
- Setting an outcome's status to `confirmed` or `verified` with `PATCH /outcomes/:id`
- Changing `visibility` on a thread, outcome or event; changing `visibility` or `important` on a reflection
- Editing or deleting the person's own reflections or reviews
- Adding evidence of kind `user_confirmation`
- Deleting a record that the person created, that the person already confirmed, or that another token created (see each resource)

## What agents create

Agent writes never become facts on their own:

| Resource | Created by a session | Created by a token |
| --- | --- | --- |
| Thread | `confirmation: "confirmed"` | `confirmation: "proposed"` |
| Outcome | requested `status`, default `confirmed`; a requested `verified` is stored as `confirmed` | `planned` if requested, otherwise `reported` (a requested `confirmed`/`verified` is stored as `reported`) |
| Life event | `confirmation: "confirmed"` | `confirmation: "proposed"` |
| Reflection | `authorType: "user"` | `authorType: "agent"` (an interpretation); `important` is forced to `false` |
| Review | `authorType: "user"` | `authorType: "agent"` |
| Activity | `aiInvolvement` defaults to `none` | `aiInvolvement` defaults to `unknown` |
| Outcome `contribution` | defaults to `human` | defaults to `collaborative` |

Reported outcomes, proposed threads and events, unreviewed agent reflections and pending proposals appear in the person's review queue (`GET /pending`) until the person resolves them.

## Errors

Every error uses the same envelope:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "This record changed since you read it",
    "details": { "expectedVersion": 3, "currentVersion": 4 }
  }
}
```

| Status | `code` | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid JSON, body or query; malformed id or cursor; a referenced thread/domain/outcome/activity/curriculum that the person does not own; an empty `PATCH`. Zod details are in `details`. |
| `401` | `UNAUTHENTICATED` | No session and no bearer token; unknown or revoked token |
| `403` | `FORBIDDEN` | Token lacks the route's scope; a [human-only action](#human-only-actions); an agent acting on a record it may not change; a cross-site session write |
| `404` | `NOT_FOUND` | Missing, owned by someone else, or not visible to this token |
| `409` | `CONFLICT` | Version mismatch; idempotency key reused with a different body; a `dedupeKey`/`externalId` that matches a record this token cannot read; a proposal that became stale; duplicate domain name; repeated `dedupeKey` inside one batch |
| `413` | `PAYLOAD_TOO_LARGE` | Body over the size limit |
| `500` | `SERVER_ERROR` | Unexpected error. Only the error name/code is logged, never the request body. |

## Size limits

| Body | Limit |
| --- | --- |
| Default (every Life write) | 256 KB |
| `POST /reviews`, `PATCH /reviews/:id` | 512 KB |
| `POST /batch` | 1 MB, at most 100 items |

The limit is checked against `Content-Length` and against the actual body. Field limits (for example `title` 200, `body` 20,000 characters for a reflection, 50,000 for a review) come from `src/lib/life/validation.ts` and are listed per endpoint below.

## Pagination

List endpoints (`/threads`, `/outcomes`, `/activities`, `/events`, `/reflections`, `/reviews`) take:

| Param | Meaning |
| --- | --- |
| `limit` | 1-100, default 50. Anything else is `400`. |
| `cursor` | The `nextCursor` of the previous page (a record id) |

They return `{ "items": [...], "nextCursor": "..." | null }`. `nextCursor` is `null` on the last page.

`/timeline` uses the same `limit` (default 50) with an **opaque** cursor: pass back the `nextCursor` string unchanged; do not parse or construct it.

Not paginated: `/domains`, `/threads/:id/goals`, `/proposals` (newest 100), `/pending` (newest 100 per section).

## Idempotency

Every create endpoint (`POST /threads`, `/threads/:id/goals`, `/outcomes`, `/activities`, `/events`, `/reflections`, `/reviews`, `/batch`) accepts an idempotency key, either:

- the `Idempotency-Key` header (at most 200 characters), or
- `idempotencyKey` in the body (the body value wins if both are sent).

The key is scoped to the user and the endpoint (goal creation is scoped per thread). Throughline stores a SHA-256 hash of the validated request body with the key:

| Retry | Result |
| --- | --- |
| Same key, same body | The original result is returned with `"replayed": true` and status `200`. Nothing new is written and no corroboration is added. |
| Same key, different body | `409 CONFLICT` |
| Same key, record since deleted | `409 CONFLICT` ("The record created with this idempotency key no longer exists") |
| No key | Not retry-safe: each request creates a new record (unless a `dedupeKey`/`externalId` matches) |

The body hash is computed after validation, so key order and surrounding whitespace in strings do not matter; a changed value does. Concurrent requests with the same key race on a unique index and the loser replays the winner's result.

Other endpoints (`PATCH`, `DELETE`, evidence, observations, domain creation) do not take idempotency keys. Use `expectedVersion` to make a `PATCH` safe to retry.

## Deduplication: `dedupeKey` and `externalId`

Idempotency protects one agent's retries. Deduplication protects against the *same real-world fact* being reported twice, by one agent or by several.

| Field | Where it deduplicates | On a match |
| --- | --- | --- |
| `dedupeKey` (≤300) | Outcomes, activities, events (unique per user and resource) | Outcomes: the existing outcome gains a **corroboration** and any evidence whose URL it does not already have; the response is `200` with `"deduplicated": true`. Activities and events: the existing record is returned with `"deduplicated": true`; nothing changes. |
| `externalId` (≤200) | Threads and reflections (unique per user and resource) | The existing record is returned with `"deduplicated": true`, `200`. |

- `externalId` is also accepted and stored on outcomes, activities and events, but it is **not** unique there and does not deduplicate. Use `dedupeKey` for those.
- Idempotency is checked first, deduplication second. A retry with the same idempotency key replays the first answer and adds no corroboration. A new request (a different key, or no key) whose `dedupeKey` matches is a deduplication; for an outcome it increments `corroborations`. `corroborations` therefore counts repeated reports, not necessarily independent sources.
- If the matching record is one the token cannot read (for example the person has since marked it `private`), the request is refused with `409 CONFLICT` ("A record with this dedupeKey or externalId already exists") and the record is neither returned nor touched.
- Two requests with the same `dedupeKey`/`externalId` at the same moment race on the unique index; the loser is answered as a deduplication.
- Derive the key from a stable source id, for example `github:acme/example-repo:release:v1.2.0`.
- When a new outcome is created, the response lists `possibleDuplicates`: other non-dismissed outcomes, visible to the caller, whose normalised title matches and whose `occurredAt` is within 7 days. They are never merged automatically; the person decides.

## Optimistic concurrency

Mutable records carry an integer `version`, incremented on every update. Send the version you read, either as `expectedVersion` in a `PATCH` body or as an `If-Match` header (`If-Match: "3"`, `W/"3"` and `3` are all accepted; the body wins if both are sent). A mismatch is `409 CONFLICT` with `details: { expectedVersion, currentVersion }`. Re-read, merge, retry. Without either, the `PATCH` applies to whatever is current.

## Proposals: when agent edits apply

An agent's `PATCH` to a thread, goal, outcome or event is decided as follows (`src/lib/life/proposals.ts`):

1. A session (the person): applies.
2. `"propose": true` in the body: always becomes a proposal.
3. The record is the agent's own unconfirmed claim, created by the **same token** (thread or event still `proposed`, outcome still `planned`/`reported`; for goals, any goal the same token created): applies.
4. Every changed field is a routine field: applies. Routine fields are `currentFocus`, `notes`, `links` for threads and `currentValue` for goals. Outcomes and events have none.
5. Otherwise, it applies only if the person enabled `agentsMayDirectlyUpdate` in settings; by default it becomes a proposal.

A proposal is answered with `202 Accepted`:

```json
{
  "applied": false,
  "proposal": {
    "id": "ckproposalexample00000001",
    "entityType": "thread",
    "entityId": "ckthreadexample000000001",
    "patch": { "status": "paused" },
    "reason": "No activity since September; Ada said they want to rest it",
    "baseVersion": 4,
    "status": "pending",
    "sourceLabel": "Hermes",
    "createdAt": "2026-12-12T09:00:00.000Z",
    "resolvedAt": null
  }
}
```

An applied edit is `200` with `"applied": true` and the updated record. Proposal statuses: `pending` → `accepted` | `rejected` | `stale`. When the person accepts, the patch is re-validated and applied as the person. If the record's version moved since `baseVersion`, the proposal is marked `stale` and accept returns `409`; if the record was deleted, it is marked `stale` and returned. Activities and reflections have no proposals: an agent may change only the ones it created (same token).

Write status codes: `201` new record, `200` replay, deduplication or applied edit, `202` filed as a proposal.

## Time zones

Weekly (Monday start), monthly and annual boundaries are computed in the person's IANA time zone (`User.timeZone`, default `UTC`) with `Intl`, so they follow daylight-saving changes. A `date=YYYY-MM-DD` parameter means that calendar day in the person's zone; a full ISO timestamp is used as is. Responses that depend on a period include `timeZone`. The person sets it with `PATCH /settings` (`{"timeZone": "America/Vancouver"}`).

## Endpoint reference

| Method | Path | Scope | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/life/context` | `life:read` | Compact categorised context for agents |
| `GET` | `/api/life/summaries/:period` | `life:read` | `weekly`, `monthly` or `annual` |
| `GET` | `/api/life/timeline` | `life:read` | Long-term view, opaque cursor |
| `GET` | `/api/life/ai-usage` | `life:read` | AI-assisted effort and impact |
| `GET` | `/api/life/pending` | `life:read` | The person's review queue |
| `POST` | `/api/life/pending/resolve` | `life:write` | Session only |
| `GET` | `/api/life/proposals` | `life:read` | Tokens see only their own |
| `POST` | `/api/life/batch` | `life:write` | Up to 100 items, all-or-nothing |
| `GET` | `/api/life/export` | `life:read` | Session only |
| `DELETE` | `/api/life/data` | `life:write` | Session only |
| `GET`, `PATCH` | `/api/life/settings` | `life:read`, `life:write` | `PATCH` session only |
| `GET`, `POST` | `/api/life/domains` | `life:read`, `life:write` | |
| `GET`, `PATCH`, `DELETE` | `/api/life/domains/:id` | `life:read`, `life:write` | `PATCH`/`DELETE` session only |
| `POST` | `/api/life/domains/reorder` | `life:write` | Session only |
| `POST` | `/api/life/domains/seed` | `life:write` | Session only |
| `GET`, `POST` | `/api/life/threads` | `life:read`, `life:write` | |
| `GET`, `PATCH`, `DELETE` | `/api/life/threads/:id` | `life:read`, `life:write` | `GET` returns the thread with related records |
| `GET`, `POST` | `/api/life/threads/:id/goals` | `life:read`, `life:write` | |
| `GET`, `PATCH`, `DELETE` | `/api/life/goals/:id` | `life:read`, `life:write` | |
| `POST` | `/api/life/goals/:id/observations` | `life:write` | |
| `POST` | `/api/life/goals/:id/evidence` | `life:write` | |
| `GET`, `POST` | `/api/life/outcomes` | `life:read`, `life:write` | |
| `GET`, `PATCH`, `DELETE` | `/api/life/outcomes/:id` | `life:read`, `life:write` | |
| `POST` | `/api/life/outcomes/:id/evidence` | `life:write` | |
| `DELETE` | `/api/life/evidence/:id` | `life:write` | |
| `GET`, `POST` | `/api/life/activities` | `life:read`, `life:write` | |
| `GET`, `PATCH`, `DELETE` | `/api/life/activities/:id` | `life:read`, `life:write` | |
| `GET`, `POST` | `/api/life/events` | `life:read`, `life:write` | |
| `GET`, `PATCH`, `DELETE` | `/api/life/events/:id` | `life:read`, `life:write` | |
| `GET`, `POST` | `/api/life/reflections` | `life:read`, `life:write` | |
| `GET`, `PATCH`, `DELETE` | `/api/life/reflections/:id` | `life:read`, `life:write` | |
| `GET`, `POST` | `/api/life/reviews` | `life:read`, `life:reviews` | |
| `GET`, `PATCH`, `DELETE` | `/api/life/reviews/:id` | `life:read`, `life:reviews` | |

The examples below use a fictional person, Ada Example, and `$THROUGHLINE_TOKEN` for the bearer token. Ids are fictional. Responses are abridged with `...` where fields repeat the record shape shown elsewhere.

### Context

`GET /api/life/context`

| Query | Default | Meaning |
| --- | --- | --- |
| `windowDays` | 30 | 1-365. How far back historical facts and interpretations reach |
| `limit` | 20 | 1-100. Maximum items per section |
| `since` | none | ISO instant. When given, `changesSince` lists audit entries after it |

Sections, each labelled by what kind of knowledge it holds (the response repeats this in `guide`):

| Section | Contents |
| --- | --- |
| `domains` | Non-archived domains |
| `currentFacts.threads` | Confirmed threads with status `exploring`, `active` or `ongoing`, with up to 10 `openGoals` each (`progress` is a 0-1 ratio only when a numeric target and current value exist, else `null`) |
| `historicalFacts` | `outcomes` confirmed/verified within the window, `events` confirmed historical within the window, `completedThreads` completed within the window |
| `userPreferences` | `settings` and `statements`: the person's own active reflections of kind `values`, `motivation` or `decision` |
| `agentInterpretations` | Active agent-written reflections within the window. Interpretations, not facts |
| `unconfirmedClaims` | `outcomes` reported and awaiting the person, `threads` and `events` still `proposed`, and `proposals` pending (a token sees only the proposals it filed) |
| `futurePlans` | Planned `outcomes`, planned `events` and open `goals` with a future target date |
| `changesSince` | `null` unless `since` was given; otherwise `{ since, hasMore, items, note }` |
| `learning` | `activeCurriculums`, `pausedCurriculums`, `summary` from the learning context, only for sessions and tokens with `learning:read`; otherwise `null` |
| `latestReview` | The most recent visible saved review, body truncated to 2,000 characters |

The response also has `snapshotAt` (the server time the snapshot was taken), `window` and `timeZone`.

`changesSince.items` are audit entries, oldest first: `{ id, entityType, entityId, action, fields, actorType, actorLabel, createdAt }`. They name fields, never values; fetch the record to see current values. Entries about records the token cannot see, and about deleted records (whose audit rows are deleted with them), are not listed. At most `max(limit, 50)` items are returned; `hasMore: true` means there are more.

Polling: keep `snapshotAt` and pass it as `since` next time. If `hasMore` is `true`, poll again with the `createdAt` of the last item.

```bash
curl -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
  "http://localhost:3000/api/life/context?windowDays=30&limit=20&since=2026-12-11T09:00:00.000Z"
```

```json
{
  "snapshotAt": "2026-12-12T09:00:00.000Z",
  "window": { "days": 30, "start": "2026-11-12T09:00:00.000Z", "limitPerSection": 20 },
  "timeZone": "America/Vancouver",
  "guide": { "currentFacts": "Confirmed by the person and current.", "...": "..." },
  "domains": [{ "id": "ckdomainexample000000001", "name": "Creative & technical projects", "description": null, "color": "#a855f7", "icon": "🛠️" }],
  "currentFacts": {
    "threads": [{
      "id": "ckthreadexample000000001", "title": "Ship the tide-pool sketchbook app", "type": "project", "status": "active",
      "priority": true, "currentFocus": "Offline sync", "motivation": "Share the sketches with my niece",
      "targetDate": null, "lastMeaningfulAt": "2026-12-10T21:00:00.000Z", "visibility": "standard", "version": 4,
      "externalId": null, "curriculumId": null, "domainIds": ["ckdomainexample000000001"],
      "openGoals": [{ "id": "ckgoalexample00000000001", "kind": "milestone", "title": "Public beta", "targetValue": 50, "currentValue": 12, "baselineValue": 0, "unit": "testers", "targetDate": "2027-02-01T00:00:00.000Z", "progress": 0.24 }]
    }]
  },
  "historicalFacts": { "outcomes": [], "events": [], "completedThreads": [] },
  "userPreferences": { "settings": { "timeZone": "America/Vancouver", "...": "..." }, "statements": [] },
  "agentInterpretations": [],
  "unconfirmedClaims": {
    "outcomes": [{ "id": "ckoutcomeexample00000001", "title": "Released v1.2.0", "occurredAt": "2026-12-10T20:00:00.000Z", "sourceLabel": "Hermes", "dedupeKey": "github:acme/example-repo:release:v1.2.0", "corroborations": 0 }],
    "threads": [], "events": [], "proposals": []
  },
  "futurePlans": { "outcomes": [], "events": [], "goals": [] },
  "latestReview": null,
  "changesSince": {
    "since": "2026-12-11T09:00:00.000Z",
    "hasMore": false,
    "items": [{ "id": "ckchangeexample000000001", "entityType": "outcome", "entityId": "ckoutcomeexample00000001", "action": "created", "fields": [], "actorType": "agent", "actorLabel": "Hermes", "createdAt": "2026-12-11T18:02:00.000Z" }],
    "note": "Field names only. Fetch the record to see current values. Deleted records are not listed."
  },
  "learning": null
}
```

Audit `action` values include `created`, `updated`, `status:<status>`, `proposed`, `corroborated`, `evidence_added`, `observed`, `confirmed`, `dismissed`, `reviewed`, `superseded`, `accepted`, `rejected`, `archived`.

### Summaries

`GET /api/life/summaries/weekly|monthly|annual?date=2026-12-07`

`date` is any day in the period (default: now). The week starts on Monday. Boundaries are in the person's time zone; `end` is exclusive.

Returns descriptive facts, never scores: `period`, `timeZone`, `start`, `end`, `quiet` (nothing accomplished, no activities, no historical events, no own reflections and no learning minutes) with a gentle `quietNote`, and:

- `outcomes`: `accomplished` (confirmed/verified), `reported`, `planned`
- `activities`: `count`, `humanMinutes` (sum of known values, `null` if none known), `humanMinutesUnknownCount`, `humanMinutesEstimatedCount`, `byClassification`
- `events`: `happened`, `planned`
- `reflections`: `yours`, `agentInterpretations`
- `goals`: goal status changes in the period
- `threads`: `started`, `statusChanges`, `touched` (ids of threads with outcomes, activities or reflections in the period)
- `learning`: `minutesLogged`, `curriculumsTouched`, `topicsCompleted` (approximate: counted by the topic's last update); `null` for tokens without `learning:read`
- `savedReviews` overlapping the period
- `resting.threads`: current confirmed threads with nothing meaningful recorded in `inactiveThreadDays` (setting, default 45)
- `aiUsage`: the [AI usage](#ai-usage) result for the period when the module is enabled, else `null`

`annual` adds `prompts`: the eight annual review questions (`created`, `learned`, `experienced`, `changed`, `becameImportant`, `stoppedBeingImportant`, `proudOf`, `carryForward`), each with `related` records to help answer it.

```bash
curl -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
  "http://localhost:3000/api/life/summaries/weekly?date=2026-12-07"
```

```json
{
  "period": "weekly",
  "timeZone": "America/Vancouver",
  "start": "2026-12-07T08:00:00.000Z",
  "end": "2026-12-14T08:00:00.000Z",
  "quiet": false,
  "quietNote": null,
  "outcomes": { "accomplished": [], "reported": [{ "id": "ckoutcomeexample00000001", "title": "Released v1.2.0", "...": "..." }], "planned": [] },
  "activities": { "count": 3, "humanMinutes": 140, "humanMinutesUnknownCount": 1, "humanMinutesEstimatedCount": 1, "byClassification": { "production": 2, "optimization": 0, "exploration": 1, "enjoyment": 0, "unclassified": 0 } },
  "events": { "happened": [], "planned": [] },
  "reflections": { "yours": [], "agentInterpretations": [] },
  "goals": [],
  "threads": { "started": [], "statusChanges": [], "touched": ["ckthreadexample000000001"] },
  "learning": { "minutesLogged": 45, "curriculumsTouched": 1, "topicsCompleted": 2, "topicsCompletedNote": "..." },
  "savedReviews": [],
  "resting": { "threads": [], "note": "..." },
  "aiUsage": null
}
```

### Timeline

`GET /api/life/timeline`

| Query | Meaning |
| --- | --- |
| `year` | 1900-2200, in the person's time zone |
| `domainId`, `threadId` | Filter |
| `kind` | Comma-separated or repeated: `outcome`, `event`, `thread_started`, `thread_status`, `goal`, `reflection` (default all) |
| `eventType` | Life event type filter |
| `includeFuture` | `true` to include planned events (historical only by default). Planned outcomes are always included and flagged `future`. |
| `limit`, `cursor` | 1-100 (default 50); opaque cursor |

Items, newest first: `{ id, kind, title, date, endDate, datePrecision, status, subtype, threadIds, domainIds, future, source }`. `outcome` items exclude dismissed outcomes; `thread_status` items are changes to `completed`, `paused`, `archived`, `active` or `ongoing`; `goal` items are achieved goals; `reflection` items are active reflections the person marked important (title truncated to 140 characters).

```json
{
  "timeZone": "America/Vancouver",
  "items": [
    { "id": "ckeventexample0000000001", "kind": "event", "title": "Moved to Lakeview", "date": "2026-06-01T00:00:00.000Z", "endDate": null, "datePrecision": "month", "status": "confirmed", "subtype": "move", "threadIds": [], "domainIds": [], "future": false, "source": { "type": "user", "label": null } }
  ],
  "nextCursor": "MjAyNi0wNi0wMVQwMDowMDowMC4wMDBafGV2ZW50Oi4uLg"
}
```

### AI usage

`GET /api/life/ai-usage?period=monthly&date=2026-12-01`, or `?from=ISO&to=ISO` (both required together; `to` after `from`). Default: the current month in the person's time zone.

Counts activities in range that have AI involvement other than `none`, or a classification other than `unclassified`, and outcomes in range whose `contribution` is `collaborative`, `ai_assisted` or `ai`. It answers whether or not the AI usage module is enabled; `enabled` says which.

- `byClassification`: per `production`, `optimization`, `exploration`, `enjoyment`, `unclassified`: `activities`, `humanMinutes`, `humanMinutesUnknownCount`, `humanMinutesEstimatedCount`, `aiRuntimeMinutes`, `agentRuns`, `tokens`. Each is a separate measure, never added together; a sum of no known values is `null` (unknown), not `0`.
- `allocation` (when enabled in settings): the person's `described` preference (default 70/20/10), the `actual` split `byActivityCount` and `byHumanMinutes` (the latter only when every classified activity has human minutes), and `excluded` counts. Enjoyment is never part of the allocation.
- `outcomes`: `total`, `confirmed`, `reported`, `planned`, and `impact` grouped by kind and unit, with `actual` and `projected` totals kept apart and `estimated` set if any value was an estimate.

### Review queue

`GET /api/life/pending`

```json
{
  "counts": { "outcomes": 1, "threads": 0, "events": 0, "interpretations": 1, "proposals": 1, "total": 3 },
  "outcomes": [{ "id": "ckoutcomeexample00000001", "title": "Released v1.2.0", "description": null, "category": "software", "occurredAt": "2026-12-10T20:00:00.000Z", "contribution": "ai_assisted", "sourceLabel": "Hermes", "corroborations": 1, "createdAt": "2026-12-10T20:05:00.000Z", "evidenceCount": 1 }],
  "threads": [],
  "events": [],
  "interpretations": [{ "id": "ckreflectionexample00001", "body": "...", "kind": "observation", "threadId": null, "sourceLabel": "Hermes", "createdAt": "2026-12-11T08:00:00.000Z" }],
  "proposals": [{ "id": "ckproposalexample00000001", "entityType": "thread", "...": "..." }]
}
```

`POST /api/life/pending/resolve` (session only; tokens `403`)

| Field | Values |
| --- | --- |
| `entityType` | `outcome`, `thread`, `event`, `reflection`, `proposal` |
| `id` | Record or proposal id |
| `action` | outcome: `confirm`, `verify`, `dismiss`; thread/event: `confirm`, `dismiss`; reflection: `confirm`, `correct`, `dismiss`; proposal: `accept`, `reject` |
| `correction` | For `correct` on a reflection: the person's own words (≤20,000) |

- `verify` needs at least one piece of evidence on the outcome (`400` otherwise).
- Confirming a reflection sets `reviewedAt`; it stays an agent interpretation. Correcting saves the person's words as a new `user` reflection that `supersedes` the interpretation, which becomes `superseded`. Dismissing sets `status: "dismissed"`.
- Thread and event `confirm`/`dismiss` set `confirmation`.

```json
{ "entityType": "outcome", "id": "ckoutcomeexample00000001", "action": "confirm" }
```

### Proposals

`GET /api/life/proposals?status=pending|accepted|rejected|stale` (default `pending`). Returns `{ "items": [proposal, ...] }`, newest 100. A token sees only the proposals it filed. Proposals are created by `PATCH` requests (see [Proposals](#proposals-when-agent-edits-apply)) and resolved through `/pending/resolve`.

### Batch ingestion

`POST /api/life/batch` (`life:write`, up to 1 MB)

| Field | Meaning |
| --- | --- |
| `items` | 1-100 of `{ "type": "outcome" \| "activity" \| "event" \| "reflection", "data": {...} }`; `data` is the same body as the single-record `POST` |
| `idempotencyKey` | Batch-level key (or the `Idempotency-Key` header). Per-item `idempotencyKey` fields are accepted but not used |
| `sourceLabel` | Default `sourceLabel` for items that do not set one |

All-or-nothing: the batch runs in one transaction; if any item fails validation or references something the person does not own, nothing is written and the error message starts with `Item <index>:` (`details.index` holds the index). Two items repeating the same `dedupeKey` (or reflection `externalId`) are `409`. Items matching an existing `dedupeKey`/`externalId` are `deduplicated` (outcomes gain a corroboration, as with single writes). A replayed batch returns the original results with every status `replayed`. Response status is `200`.

```json
{
  "idempotencyKey": "hermes-sync-2026-12-12",
  "sourceLabel": "Hermes",
  "items": [
    { "type": "activity", "data": { "summary": "Pair-debugged offline sync", "occurredAt": "2026-12-11T19:00:00Z", "humanMinutes": 50, "aiRuntimeMinutes": 12, "agentCount": 2, "classification": "production", "dedupeKey": "hermes:session:2026-12-11-a" } },
    { "type": "outcome", "data": { "title": "Offline sync works on Android", "occurredAt": "2026-12-11", "category": "software", "dedupeKey": "github:acme/example-repo:pr:42" } }
  ]
}
```

```json
{
  "replayed": false,
  "results": [
    { "index": 0, "type": "activity", "id": "ckactivityexample0000001", "status": "created" },
    { "index": 1, "type": "outcome", "id": "ckoutcomeexample00000002", "status": "created" }
  ],
  "counts": { "created": 2, "deduplicated": 0 }
}
```

### Export and deletion

`GET /api/life/export` (session only; tokens `403`) downloads every life record as JSON (`format: "throughline-life-export"`, `version: 1`), including private records, proposals and the audit `history`. Internal token ids are removed; provenance labels stay. Learning data is not part of this export (the existing learning export in Settings covers it).

`DELETE /api/life/data` (session only) with body `{"confirm": "delete my life data"}` (case-insensitive) permanently deletes every life record, all life audit rows, proposals, life settings and the life idempotency records, and returns per-table `counts`. Learning data and the account are untouched.

### Settings

`GET /api/life/settings` → `{ "settings": {...} }`:

```json
{
  "settings": {
    "timeZone": "America/Vancouver",
    "modules": { "aiUsage": false, "reviews": true },
    "aiAllocation": { "enabled": true, "production": 70, "optimization": 20, "exploration": 10, "note": "..." },
    "inactiveThreadDays": 45,
    "agentsMayDirectlyUpdate": false,
    "updatedAt": "2026-12-12T09:00:00.000Z"
  }
}
```

`PATCH /api/life/settings` (session only): `aiUsageEnabled`, `allocationEnabled`, `allocationProduction`, `allocationOptimization`, `allocationExploration` (integers 0-100 that must add up to 100 after the change), `reviewsEnabled`, `inactiveThreadDays` (7-3650), `agentsMayDirectlyUpdate`, `timeZone` (an IANA name `Intl` accepts). At least one field. `reviewsEnabled` is a UI preference; the API does not block reviews when it is off.

### Domains

Domains are the person's own frame for their life (for example "Health & fitness"). They have no scores.

- `GET /domains?includeArchived=true` → `{ "items": [domain with counts { threads, outcomes }] }`
- `POST /domains` (agents allowed): `name` (≤80, required, unique case-insensitively among non-archived domains, else `409`), `description` (≤500), `color` (`#RRGGBB`, default `#14b8a6`), `icon` (≤16), `sortOrder`. At most 100 domains. `201 { "domain": {...} }`
- `GET /domains/:id` → `{ "domain": {...} }`
- `PATCH /domains/:id` (session only): the same fields plus `archived` (boolean) and `expectedVersion`
- `DELETE /domains/:id` (session only): removes the domain; threads, outcomes and events keep existing without the tag
- `POST /domains/reorder` (session only): `{ "domainIds": [...] }` (1-100, all owned) → all domains in the new order
- `POST /domains/seed` (session only): `{ "names": [...] }` (optional subset) adds the starter domains the person does not already have

### Threads

A thread is anything the person is carrying through life: a project, goal, learning, interest, practice, transition or open-ended pursuit. Only `title` is required.

`GET /threads`: `status` (comma-separated: `exploring`, `active`, `ongoing`, `paused`, `completed`, `archived`; archived are excluded unless listed or `includeArchived=true`), `domainId`, `type`, `q` (title contains, ≤200), `limit`, `cursor`. Ordered by priority, then most recently updated. Tokens never see dismissed threads in the list.

`POST /threads` body:

| Field | Type |
| --- | --- |
| `title` | string ≤160, required |
| `description` | ≤4,000 |
| `type` | `project`, `goal`, `learning`, `interest`, `practice`, `transition`, `open_ended` (default `learning` if `curriculumId` is set, else `open_ended`) |
| `status` | default `active` |
| `motivation`, `significance`, `desiredOutcomes` | ≤2,000 each |
| `currentFocus` | ≤500 |
| `targetDate` | date |
| `notes` | ≤20,000 (Markdown) |
| `links` | up to 30 `{ label ≤120, url }` |
| `visibility` | `standard` (default), `sensitive`, `private` |
| `priority` | boolean |
| `domainIds` | up to 20 owned domain ids |
| `curriculumId` | integer id of an owned learning curriculum, or `null` |
| `externalId` | ≤200, deduplicates threads |
| `sourceLabel` | ≤80 |
| `idempotencyKey` | ≤200 |

```bash
curl -X POST http://localhost:3000/api/life/threads \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: hermes-thread-sketchbook" \
  -d '{"title":"Ship the tide-pool sketchbook app","type":"project","currentFocus":"Offline sync","externalId":"hermes:thread:sketchbook"}'
```

`201`:

```json
{
  "thread": {
    "id": "ckthreadexample000000001", "title": "Ship the tide-pool sketchbook app", "description": null,
    "type": "project", "status": "active", "motivation": null, "significance": null, "desiredOutcomes": null,
    "currentFocus": "Offline sync", "targetDate": null, "notes": null, "links": [], "visibility": "standard",
    "priority": false, "confirmation": "proposed", "domainIds": [], "curriculum": null,
    "externalId": "hermes:thread:sketchbook", "version": 1, "source": { "type": "agent", "label": "Hermes" },
    "statusChangedAt": "2026-12-12T09:00:00.000Z", "lastMeaningfulAt": null, "archivedAt": null,
    "createdAt": "2026-12-12T09:00:00.000Z", "updatedAt": "2026-12-12T09:00:00.000Z",
    "counts": { "goals": 0, "outcomes": 0, "activities": 0, "events": 0, "reflections": 0 }
  },
  "created": true, "deduplicated": false, "replayed": false
}
```

`GET /threads/:id` → `{ thread, goals, outcomes, activities, events, reflections, history }`: the thread, its goals, up to 50 of each related record (summaries), active reflections, and up to 50 audit entries for the thread.

`PATCH /threads/:id`: any create field except `externalId`, `sourceLabel`, `idempotencyKey`, plus `expectedVersion`, `propose`, `reason` (≤500, shown with a proposal) and `changeNote` (≤500, kept as the audit entry's summary). `domainIds` replaces the whole set. A status change records `statusChangedAt` (and `archivedAt` for `archived`) and a `status:<status>` audit entry, which feeds summaries and the timeline. Tokens may not send `visibility` (`403`). See [Proposals](#proposals-when-agent-edits-apply) for when an agent's change applies.

```bash
curl -X PATCH http://localhost:3000/api/life/threads/ckthreadexample000000001 \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -H 'If-Match: "4"' \
  -d '{"currentFocus":"Beta feedback round"}'
```

`200 { "applied": true, "thread": {...} }` (routine field), or `202 { "applied": false, "proposal": {...} }` for important fields.

`DELETE /threads/:id` → `{ "id": "...", "deleted": true }`. Tokens may delete only threads they created that are still `proposed`. Deleting a thread deletes its goals and their observations and evidence, and its links to outcomes, activities and events (those records stay); reflections keep existing with `threadId` set to `null`.

### Goals and milestones

`GET /threads/:id/goals` → `{ "items": [goal] }`. `GET /goals/:id` → `{ "goal": {...} }`.

`POST /threads/:id/goals`: `kind` (`goal` default, `milestone`), `title` (≤200, required), `successDescription` (≤2,000), `targetValue`, `baselineValue`, `currentValue` (numbers or `null`), `unit` (≤40), `targetDate`, `sortOrder`, `idempotencyKey`, `sourceLabel`. `201 { goal, created, replayed }`.

A goal reports `measurable: true` and a `progress` ratio (0-1) only with a numeric target and a current value; qualitative goals report `progress: null`.

`PATCH /goals/:id`: the create fields (except `idempotencyKey`, `sourceLabel`) plus `status` (`open`, `achieved`, `revised`, `paused`, `let_go`; there is no "failed"), `statusNote` (≤1,000), `expectedVersion`, `propose`, `reason`. `achieved` sets `achievedAt`. For agents, `currentValue` alone applies directly; other changes to a goal the token did not create become proposals.

`POST /goals/:id/observations`: `value`, `note` (≤1,000), `isEstimate`, `observedAt`, `sourceLabel`. The latest observation with a value becomes the goal's `currentValue`. `201 { "goal": {...} }`.

`POST /goals/:id/evidence`: same body as outcome evidence. `201 { "evidence": {...} }`.

`DELETE /goals/:id`: tokens may delete only goals they created.

### Outcomes

An outcome is a meaningful result: something made, learned, decided, reached or experienced.

`GET /outcomes`: `status` (comma-separated; dismissed are excluded unless listed), `category`, `contribution`, `threadId`, `domainId`, `from`, `to` (by `occurredAt`, `to` exclusive), `q`, `limit`, `cursor`. Newest `occurredAt` first.

`POST /outcomes` body:

| Field | Type |
| --- | --- |
| `title` | ≤200, required |
| `occurredAt` | date, required |
| `occurredEndAt` | date, not before `occurredAt` |
| `datePrecision` | `day` (default), `month`, `year`, `approximate` |
| `description` | ≤4,000 |
| `category` | `creative_work`, `software`, `skill`, `professional`, `financial`, `personal_milestone` (default), `experience`, `capability`, `decision`, `time_reclaimed`, `problem_solved` |
| `status` | see [What agents create](#what-agents-create) |
| `contribution` | `human`, `collaborative`, `ai_assisted`, `ai` |
| `significance` | ≤2,000 |
| `reflection` | ≤4,000 |
| `impactKind` | `project_delivered`, `reusable_asset`, `skill_acquired`, `workflow_automated`, `recurring_time_saved`, `opportunity_created`, `revenue_earned`, `ip_produced`, `other` |
| `impactValue`, `impactUnit` (≤40) | a number and its unit |
| `impactIsEstimate`, `impactIsProjected` | booleans; projected values are reported apart from actual ones |
| `visibility` | default `standard` |
| `threadIds`, `domainIds` (≤20 each), `activityIds` (≤50) | owned ids |
| `evidence` | up to 20 evidence objects (below) |
| `dedupeKey` | ≤300 |
| `externalId`, `sourceLabel`, `idempotencyKey` | provenance |

Evidence object: `kind` (`github_commit`, `github_release`, `document`, `photo`, `url`, `benchmark`, `user_confirmation`, `other`; default `url` when a URL is given, else `other`), `title` (≤200), `url`, `description` (≤2,000), `capturedAt` (default now), `sourceLabel`. Evidence needs a `url`, `title` or `description` (or kind `user_confirmation`, which only the person may add).

```bash
curl -X POST http://localhost:3000/api/life/outcomes \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: outcome-github-acme-example-repo-v1.2.0" \
  -d '{
    "title": "Released v1.2.0 of the sketchbook app",
    "occurredAt": "2026-12-10T20:00:00Z",
    "category": "software",
    "contribution": "ai_assisted",
    "impactKind": "project_delivered", "impactValue": 1, "impactUnit": "release",
    "threadIds": ["ckthreadexample000000001"],
    "dedupeKey": "github:acme/example-repo:release:v1.2.0",
    "evidence": [{ "kind": "github_release", "title": "v1.2.0", "url": "https://github.example.test/acme/example-repo/releases/tag/v1.2.0" }]
  }'
```

`201`:

```json
{
  "outcome": {
    "id": "ckoutcomeexample00000001", "title": "Released v1.2.0 of the sketchbook app", "description": null,
    "category": "software", "occurredAt": "2026-12-10T20:00:00.000Z", "occurredEndAt": null, "datePrecision": "day",
    "significance": null, "reflection": null, "status": "reported", "contribution": "ai_assisted",
    "impact": { "kind": "project_delivered", "value": 1, "unit": "release", "isEstimate": false, "isProjected": false },
    "visibility": "standard", "threadIds": ["ckthreadexample000000001"], "domainIds": [], "activityIds": [],
    "evidence": [{ "id": "ckevidenceexample0000001", "outcomeId": "ckoutcomeexample00000001", "goalId": null, "kind": "github_release", "title": "v1.2.0", "url": "https://github.example.test/acme/example-repo/releases/tag/v1.2.0", "description": null, "capturedAt": "2026-12-12T09:00:00.000Z", "source": { "type": "agent", "label": "Hermes" }, "createdAt": "2026-12-12T09:00:00.000Z" }],
    "externalId": null, "dedupeKey": "github:acme/example-repo:release:v1.2.0", "corroborations": 0, "confirmedAt": null,
    "version": 1, "source": { "type": "agent", "label": "Hermes" },
    "createdAt": "2026-12-12T09:00:00.000Z", "updatedAt": "2026-12-12T09:00:00.000Z"
  },
  "created": true, "deduplicated": false, "replayed": false, "possibleDuplicates": []
}
```

A later report with the same `dedupeKey` (without the same idempotency key) returns `200` with `"created": false, "deduplicated": true` and `corroborations` incremented. A retry with the same idempotency key returns `200` with `"replayed": true` instead.

`GET /outcomes/:id` → `{ "outcome": {...} }`.

`PATCH /outcomes/:id`: create fields except `dedupeKey`, `externalId`, `sourceLabel`, `idempotencyKey`, `evidence`, plus `expectedVersion`, `propose`, `reason`. `threadIds`, `domainIds`, `activityIds` replace the whole set. Tokens may not set `status` to `confirmed`/`verified` or change `visibility` (`403`). `verified` requires evidence. Becoming confirmed sets `confirmedAt` and marks linked threads as meaningfully touched.

`DELETE /outcomes/:id`: tokens may delete only outcomes they created that are still `planned` or `reported`. Its evidence is deleted with it.

`POST /outcomes/:id/evidence` → `201 { "evidence": {...} }`. `DELETE /evidence/:id`: tokens may remove only evidence they added. When a `verified` outcome loses its last evidence it returns to `confirmed`.

### Activities

An activity is effort: what was done, separate from what came of it. Human minutes, AI runtime, agent count and tokens are separate fields; leave unknown values out (they stay `null`, never `0`).

`GET /activities`: `threadId`, `classification`, `from`, `to`, `limit`, `cursor`.

`POST /activities` body: `summary` (≤300, required), `occurredAt` (required), `details` (≤4,000), `humanMinutes` (0-100,000 or `null`), `humanMinutesEstimate`, `aiRuntimeMinutes` (0-1,000,000), `agentCount` (0-10,000), `tokenCount` (0-10^12), `humanInvolvement` and `aiInvolvement` (`unknown`, `none`, `light`, `substantial`, `primary`; human defaults to `unknown`), `classification` (`production`, `optimization`, `exploration`, `enjoyment`, `unclassified` default), `reflection` (≤2,000), `evidenceUrl`, `visibility`, `threadIds` (≤20), `outcomeIds` (≤50), `dedupeKey`, `externalId`, `sourceLabel`, `idempotencyKey`.

```json
{
  "summary": "Refactored the sync queue with two coding agents",
  "occurredAt": "2026-12-11T19:00:00-08:00",
  "humanMinutes": 40, "humanMinutesEstimate": true,
  "aiRuntimeMinutes": 18, "agentCount": 2, "tokenCount": 420000,
  "humanInvolvement": "substantial", "aiInvolvement": "substantial",
  "classification": "production",
  "threadIds": ["ckthreadexample000000001"],
  "dedupeKey": "hermes:session:2026-12-11-b"
}
```

`201 { activity, created, deduplicated, replayed }`; the activity has `effort: { humanMinutes, humanMinutesEstimate, aiRuntimeMinutes, agentCount, tokenCount, humanInvolvement, aiInvolvement }`.

`GET /activities/:id`, `PATCH /activities/:id` (create fields except provenance and `dedupeKey`, plus `expectedVersion`; `200 { "activity": {...} }`), `DELETE /activities/:id`. Tokens may change or delete only activities they recorded.

### Life events

Significant happenings: travel, relationships, moves, career changes, discoveries, firsts, purchases, memories, transitions. Dates may be approximate.

`GET /events`: `timeframe` (`historical`, `planned`), `eventType`, `threadId`, `domainId`, `from`, `to` (by `startDate`), `limit`, `cursor`. Dismissed events are never listed.

`POST /events` body: `title` (≤200, required), `startDate` (required), `endDate` (not before `startDate`), `datePrecision` (`day`, `month`, `year`, `approximate`), `timeframe` (default `planned` if `startDate` is in the future, else `historical`), `eventType` (`travel`, `relationship`, `move`, `career`, `discovery`, `first`, `purchase`, `memory` default, `transition`, `other`), `description` (≤4,000), `location` (≤200), `people` (up to 30 names ≤120), `mediaLinks` (up to 30 `{label, url}`), `reflection` (≤4,000), `visibility`, `threadIds`, `domainIds`, `dedupeKey`, `externalId`, `sourceLabel`, `idempotencyKey`.

```json
{ "title": "Trip to the coast with Ben Example", "startDate": "2026-08", "datePrecision": "month", "eventType": "travel", "location": "Seaside Example", "dedupeKey": "calendar:example.test:evt-778" }
```

`201 { event, created, deduplicated, replayed }`. `GET /events/:id`, `PATCH /events/:id` (create fields except provenance and `dedupeKey`, plus `expectedVersion`, `propose`, `reason`; `200`/`202`), `DELETE /events/:id` (tokens: only events they created that are still `proposed`).

### Reflections

The person's own words (`authorType: "user"`) or an agent's interpretation (`authorType: "agent"`). Interpretations are labelled as such everywhere and never become facts.

`GET /reflections`: `threadId`, `domainId`, `authorType` (`user`, `agent`), `status` (`active` default, `dismissed`, `superseded`), `from`, `to` (by `createdAt`), `limit`, `cursor`.

`POST /reflections` body: `body` (≤20,000, required), `kind` (`observation` default, `motivation`, `new_interest`, `lesson`, `decision`, `values`, `pause_reason`, `retrospective`), `threadId`, `domainId`, `periodStart`, `periodEnd`, `important` (person only), `visibility`, `externalId` (deduplicates), `sourceLabel`, `idempotencyKey`.

```json
{ "body": "Ada has worked on the sketchbook app most evenings this month; it may be their main creative outlet right now.", "kind": "observation", "threadId": "ckthreadexample000000001", "externalId": "hermes:reflection:2026-12-weekly" }
```

`201 { reflection, created, deduplicated, replayed }`. `GET /reflections/:id`. `PATCH /reflections/:id`: create fields except provenance, plus `expectedVersion`; tokens may revise only their own interpretations and may not change `visibility` or `important`. `DELETE /reflections/:id`: tokens only their own interpretations. Confirm, correct or dismiss through `/pending/resolve`.

### Reviews

Saved weekly, monthly or annual reviews, written by the person or by an agent. Throughline supplies the facts (`/summaries`); the narrative is written elsewhere and saved here.

`GET /reviews?period=weekly|monthly|annual&limit=&cursor=` (`life:read`), newest `periodStart` first. `GET /reviews/:id`.

`POST /reviews` (`life:reviews`, 512 KB): `period` (required), `periodStart` (required), `periodEnd` (default: the end of the period containing `periodStart`, in the person's time zone; must be after `periodStart`), `title` (≤200), `body` (≤50,000, required), `answers` (object of up to 60-character keys to ≤10,000-character strings, for example the annual prompt keys), `visibility`, `idempotencyKey`, `sourceLabel`.

Send `periodStart` and `periodEnd` as the exact `start` and `end` instants returned by `GET /summaries/:period`. A date-only `periodStart` is midnight UTC, which for people west of UTC falls in the previous local day and makes the default `periodEnd` the end of the *previous* period (see [Known gaps](#known-gaps)).

```bash
curl -X POST http://localhost:3000/api/life/reviews \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: hermes-weekly-review-2026-12-07" \
  -d '{"period":"weekly","periodStart":"2026-12-07T08:00:00.000Z","periodEnd":"2026-12-14T08:00:00.000Z","title":"A steady week","body":"You shipped v1.2.0 and spent two calm evenings on sync. Nothing needs catching up."}'
```

`201 { review, created, replayed }` with `authorType: "agent"`. `PATCH /reviews/:id` (`life:reviews`): `title`, `body`, `answers`, `visibility`, `expectedVersion`; tokens may revise only reviews they wrote. `DELETE /reviews/:id` (`life:reviews`): tokens only their own.

## Known gaps

Behaviour in the current code that is weaker than the intended rules in `docs/LIFE_IMPLEMENTATION.md`. Agents should not rely on these; they are listed so they can be fixed.

- `POST /batch` deduplicates items without the visibility check that single-record writes have: an item whose `dedupeKey` (or reflection `externalId`) matches a record the token cannot read is reported as `deduplicated` with that record's id, and a matching outcome gains a corroboration.
- An idempotent replay loads the record it created without a visibility check, so a replay after the person made that record `sensitive`/`private` still returns it.
- Thread `changeNote` is stored in the audit entry's `summary` (up to 200 characters), so the audit trail is not strictly field names only.
- A token may change the `visibility` of a review it wrote.
- `POST /goals/:id/evidence` checks that the goal belongs to the person but not that its thread is visible to the token.
- `POST /reviews` computes the default `periodEnd` from `periodStart` as an instant; a date-only `periodStart` (midnight UTC) can therefore land in the previous local period for people west of UTC. Send explicit `start`/`end` instants from `/summaries`.
