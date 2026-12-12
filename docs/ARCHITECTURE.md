# Architecture

Throughline is a personal life continuity platform: "A life remembered, not a life scored." It keeps a durable, private record of what a person is pursuing, what came of it, what happened to them and what they think about it, and it exposes that record to the person (web app) and to the agents they authorise (Agent API).

This document describes the system as implemented in `src/lib/life`, `src/app/api/life`, `src/lib/api` and `prisma/schema.prisma`. Endpoint details are in [API.md](API.md); agent guidance is in [HERMES.md](HERMES.md).

## System overview

```text
  Person (browser)                     Agents / scripts (Hermes, other assistants)
        |                                         |
        | Auth.js session cookie                  | Authorization: Bearer tl_...
        v                                         v
  Next.js App Router ---------------------------------------------------------
  | pages + server actions (src/actions)   API routes (src/app/api/life/**)  |
  |        \                                  /                              |
  |         \--> LifeActor (human | agent) <--/   src/lib/life/http.ts       |
  |                      |                                                   |
  |          services: src/lib/life/*.ts  (the source of truth for rules)    |
  |                      |                                                   |
  |               Prisma 7 client (@prisma/adapter-pg)                       |
  ----------------------------------------------------------------------------
                         |
                     PostgreSQL
```

- **Routes** are thin. `lifeRoute(scope, handler)` in `src/lib/life/http.ts` authenticates (session or bearer token via `requireUser`), checks the scope, enforces same-origin for session writes, builds a `LifeActor` and turns thrown `ApiError`s into the JSON error envelope.
- **Services** in `src/lib/life` hold every rule: ownership, visibility, who may confirm, when an edit becomes a proposal, idempotency, deduplication, versioning and audit. Server actions used by the web app call the same services with a human actor, so the UI and the API cannot drift apart.
- **Validation** is Zod (`src/lib/life/validation.ts`): every string is length-capped, links must be http(s), enums are closed.
- **No outbound calls.** Throughline calls no model provider, sends no notifications, runs no scheduler and adds no telemetry.

## Ownership boundaries

| Concern | Throughline | Agents |
| --- | --- | --- |
| Identity, authentication, API tokens | Owns | Hold a token the person issued |
| Durable state (threads, outcomes, events, ...) | Owns | Read and propose through the API |
| Provenance and audit | Records who wrote what | Supply honest `sourceLabel`s and stable ids |
| Privacy (visibility, scopes) | Enforces | Respect it; never try to infer hidden records |
| Confirmation of claims | Only the person, in a session | Report; never confirm |
| Summaries | Structured, descriptive facts | Write the narrative |
| Reasoning, planning, coaching | None | Own |
| Scheduling, notifications, delivery tone | None | Own |
| Model choice | Model-agnostic | Own |

Throughline does not orchestrate agents. Several independent agents may write to one person's record; idempotency keys, deduplication keys, versions and proposals are the coordination mechanism, not a central planner.

## Actors

Every service call takes a `LifeActor` (`src/lib/life/actor.ts`):

| Field | Session | Bearer token |
| --- | --- | --- |
| `actorType` | `user` | `agent` |
| `label` | `null` | the token's label |
| `tokenId` | `null` | the token's id |
| `canReadSensitive` | true | has `life:sensitive` |
| `canWriteReviews` | true | has `life:reviews` |
| `canReadLearning` | true | has `learning:read` (or `learning:write`) |

Rules branch on `actorType`, not on scopes: confirming, verifying, accepting proposals, exporting, deleting all data and changing settings are human-only whatever scopes a token holds.

## Data model

All life ids are cuid strings. Every life table carries `userId` (except pure join tables and `LifeGoalObservation`, which hang off owned rows) and every query filters by it; cross-user access is a `404`. Deleting a `User` cascades to every life table.

Common columns on mutable records:

| Column | Meaning |
| --- | --- |
| `visibility` | `standard`, `sensitive`, `private` |
| `version` | Optimistic concurrency counter, incremented on each update |
| `sourceType` | `user` or `agent` (the schema comment also mentions `integration`; the code writes only `user` and `agent`) |
| `sourceLabel` | Readable provenance, such as the token label |
| `sourceTokenId` | The token that created the row |
| `externalId` | The caller's own id (unique per user on threads and reflections only) |
| `dedupeKey` | Deduplication key (unique per user on outcomes, activities, events) |

```mermaid
erDiagram
    User ||--o| LifeSettings : has
    User ||--o{ LifeDomain : has
    User ||--o{ LifeThread : has
    User ||--o{ LifeOutcome : has
    User ||--o{ LifeActivity : has
    User ||--o{ LifeEvent : has
    User ||--o{ LifeReflection : has
    User ||--o{ LifeReview : has
    User ||--o{ LifeChangeProposal : has
    User ||--o{ LifeChange : has
    User ||--o{ Curriculum : has
    Curriculum |o--o{ LifeThread : "linked by curriculumId"
    LifeThread ||--o{ LifeThreadDomain : ""
    LifeDomain ||--o{ LifeThreadDomain : ""
    LifeThread ||--o{ LifeGoal : has
    LifeGoal ||--o{ LifeGoalObservation : has
    LifeGoal ||--o{ LifeEvidence : supports
    LifeOutcome ||--o{ LifeEvidence : supports
    LifeOutcome ||--o{ LifeOutcomeThread : ""
    LifeThread ||--o{ LifeOutcomeThread : ""
    LifeOutcome ||--o{ LifeOutcomeDomain : ""
    LifeDomain ||--o{ LifeOutcomeDomain : ""
    LifeActivity ||--o{ LifeActivityThread : ""
    LifeThread ||--o{ LifeActivityThread : ""
    LifeActivity ||--o{ LifeActivityOutcome : ""
    LifeOutcome ||--o{ LifeActivityOutcome : ""
    LifeEvent ||--o{ LifeEventThread : ""
    LifeThread ||--o{ LifeEventThread : ""
    LifeEvent ||--o{ LifeEventDomain : ""
    LifeDomain ||--o{ LifeEventDomain : ""
    LifeThread |o--o{ LifeReflection : "threadId (set null)"
    LifeDomain |o--o{ LifeReflection : "domainId (set null)"
    LifeReflection |o--o| LifeReflection : supersedes
```

`LifeChangeProposal` and `LifeChange` refer to records by `(entityType, entityId)` rather than by foreign key, so one table serves every entity type.

### LifeSettings

One row per user, created on first read (read first; insert with `ON CONFLICT DO NOTHING` only when missing, so concurrent first reads create one row).

| Field | Default | Meaning |
| --- | --- | --- |
| `aiUsageEnabled` | false | Optional AI usage module (adds `aiUsage` to summaries) |
| `allocationEnabled` | false | Show the described AI allocation. Turning it on needs all three percentages |
| `allocationProduction` / `Optimization` / `Exploration` | `null` / `null` / `null` | A described preference: all three `null`, or all three set and summing to 100; enjoyment is never counted. No split is suggested |
| `reviewsEnabled` | true | UI preference; not enforced by the API |
| `inactiveThreadDays` | 45 | After this many days without meaningful activity a current thread is listed as "resting" |
| `agentsMayDirectlyUpdate` | false | When true, agents' non-routine edits apply directly instead of becoming proposals |

The time zone lives on `User.timeZone` (IANA name, default `UTC`), not here.

### LifeDomain

The person's own frame for their life (for example "Health & fitness"). `name`, `description`, `color` (`#RRGGBB`), `icon`, `sortOrder`, `archivedAt`, `confirmation` (`confirmed` default; `proposed` when an agent created it), `version`, `sourceType`, `sourceTokenId`, `sourceLabel`. No scores, no visibility. Names are unique case-insensitively among non-archived domains (enforced in the service). At most 100 per user. Agents may create a domain, which stays `proposed` until the person confirms or dismisses it (dismissing also archives it); only the person renames, archives, reorders, seeds or deletes them. Linked to threads, outcomes and events through join tables, and to reflections by `domainId`.

### LifeThread

Anything carried through life. Only `title` is required.

| Field | Notes |
| --- | --- |
| `type` | `project`, `goal`, `learning`, `interest`, `practice`, `transition`, `open_ended` |
| `status` | `exploring`, `active`, `ongoing`, `paused` (shown as "Resting"), `completed`, `archived` |
| `confirmation` | `confirmed` (created by the person or confirmed) or `proposed` (created by an agent), or `dismissed` |
| `motivation`, `significance`, `desiredOutcomes`, `currentFocus`, `notes`, `links` | Optional free text and links |
| `priority`, `targetDate` | Optional |
| `curriculumId` | Optional link to a learning `Curriculum` (`ON DELETE SET NULL`) |
| `statusChangedAt`, `archivedAt` | Set on status changes |
| `lastMeaningfulAt` | Advanced (never moved back) by linked activities from anyone, outcomes when created or patched as confirmed, and the person's own historical events and reflections; drives "resting" |

### LifeGoal and LifeGoalObservation

Optional goals or milestones inside a thread (`kind`: `goal` or `milestone`). `targetValue`, `baselineValue`, `currentValue`, `unit` make a goal measurable; `progress` is computed (`(current - baseline) / (target - baseline)`, clamped to 0-1) only when target and current exist, otherwise `null`. `status`: `open`, `achieved`, `revised`, `paused`, `let_go` (no "failed"); `statusNote`; `achievedAt`. Observations record a value or note over time (`isEstimate`, `observedAt`, provenance); the latest observation with a value becomes `currentValue`. Goals follow their thread's visibility.

### LifeOutcome

A meaningful result.

| Field | Notes |
| --- | --- |
| `title`, `description`, `category` | Categories: `creative_work`, `software`, `skill`, `professional`, `financial`, `personal_milestone`, `experience`, `capability`, `decision`, `time_reclaimed`, `problem_solved` |
| `occurredAt`, `occurredEndAt`, `datePrecision` | `day`, `month`, `year`, `approximate` |
| `status` | `planned`, `reported`, `confirmed`, `verified`, `dismissed` |
| `contribution` | `human`, `collaborative`, `ai_assisted`, `ai`, `unknown` (not recorded) |
| `impactKind`, `impactValue`, `impactUnit`, `impactIsEstimate`, `impactIsProjected` | Measured or projected impact; projected and actual are summed separately |
| `significance`, `reflection` | The person's words |
| `dedupeKey`, `corroborations` | Deduplication |
| `confirmedAt` | Set the first time it becomes confirmed or verified |

Linked to threads, domains and activities (join tables) and to `LifeEvidence`.

### LifeEvidence

Supports an outcome or a goal: `kind` (`github_commit`, `github_release`, `document`, `photo`, `url`, `benchmark`, `user_confirmation`, `other`), `title`, `url`, `description`, `capturedAt`, provenance. Deleted with its outcome or goal.

### LifeActivity

Effort, separate from outcomes. `summary`, `details`, `occurredAt`, `classification` (`production`, `optimization`, `exploration`, `enjoyment`, `unclassified`), and separate, nullable effort fields: `humanMinutes` (+ `humanMinutesEstimate`), `aiRuntimeMinutes`, `agentCount`, `tokenCount`, `humanInvolvement`, `aiInvolvement` (`unknown`, `none`, `light`, `substantial`, `primary`). `null` means unknown and is never treated as zero; the measures are never added together. Linked to threads and outcomes.

### LifeEvent

A significant happening, past or planned: `eventType` (`travel`, `relationship`, `move`, `career`, `discovery`, `first`, `purchase`, `memory`, `transition`, `other`), `timeframe` (`historical` or `planned`), `startDate`, `endDate`, `datePrecision`, `location`, `people` (names only), `mediaLinks`, `reflection`, `confirmation`. Linked to threads and domains.

### LifeReflection

The person's own words (`authorType: "user"`) or an agent's interpretation (`authorType: "agent"`). `kind` (`observation`, `motivation`, `new_interest`, `lesson`, `decision`, `values`, `pause_reason`, `retrospective`), optional `threadId`/`domainId` (`SET NULL` on delete), `periodStart`/`periodEnd`, `important` (the person's flag), `status` (`active`, `dismissed`, `superseded`), `supersedesId`, `reviewedAt` (the person looked at an interpretation and kept it).

### LifeReview

A saved weekly, monthly or annual review: `period`, `periodStart`, `periodEnd`, `title`, `body`, `answers` (JSON, for example the annual prompts), `authorType` (`user` or `agent`).

### LifeChangeProposal

A change an agent proposed to an existing thread, goal, outcome or event: `entityType`, `entityId`, `patch` (JSON, validated again when accepted), `reason`, `baseVersion` (the record's version when proposed), `status`, `sourceLabel`, `sourceTokenId`, `resolvedAt`.

### LifeChange

The audit trail: `entityType`, `entityId`, `action`, `fields` (names only), `summary` (optional, up to 200 characters), `actorType`, `actorLabel`, `tokenId`, `createdAt`.

### Supporting tables

`AgentRequest` (shared with the learning import) stores idempotency records: `(userId, endpoint, idempotencyKey)` is unique; `requestHash` is the SHA-256 of the validated body; `resourceKey` is the id of the created life record (or, for a batch, the JSON list of item results). The life migration added the `resourceKey` column. `ApiToken` stores token hashes and scopes.

## Lifecycles

Throughline records transitions; it does not force a path. The person can move most things in any direction, and a change of mind is never recorded as failure.

### Thread status

```mermaid
stateDiagram-v2
    [*] --> active : default
    [*] --> exploring
    exploring --> active
    active --> ongoing
    active --> paused
    paused --> active
    active --> completed
    ongoing --> paused
    completed --> archived
    paused --> archived
    archived --> active : reopen
```

The diagram shows typical moves; the service accepts any status from any status. Each change sets `statusChangedAt`, sets `archivedAt` when entering `archived` (and clears it otherwise) and writes a `status:<status>` audit entry, which summaries and the timeline read. `exploring`, `active` and `ongoing` count as "current". Agent status changes are proposals unless the thread is the agent's own proposed thread or the person allowed direct updates.

### Confirmation (threads, life events, goals and domains)

```mermaid
stateDiagram-v2
    [*] --> confirmed : created by the person
    [*] --> proposed : created by an agent
    proposed --> confirmed : person confirms
    proposed --> dismissed : person dismisses
    confirmed --> dismissed : person dismisses
    dismissed --> confirmed : person confirms
```

Only the person resolves (`POST /api/life/pending/resolve`). Context shows only confirmed threads, goals and domains as facts; proposed ones appear under `unconfirmedClaims`. Tokens do not see dismissed goals or domains.

**Planned events.** An event is a plan only while `timeframe = 'planned'` and `startDate >= now`. Reads apply that rule (`isPlannedEvent`, `plannedEventWhere`, `pastEventWhere` in `src/lib/life/common.ts`), so a plan whose date has passed is history everywhere without a background job. The stored `timeframe` is derived from `startDate` on create and when a patch changes `startDate` without naming a timeframe.

### Outcome status

```mermaid
stateDiagram-v2
    [*] --> planned
    [*] --> reported : agent report
    [*] --> confirmed : person records
    planned --> reported
    reported --> confirmed : person confirms
    reported --> dismissed : person dismisses
    confirmed --> verified : person verifies, needs evidence
    verified --> confirmed : last evidence removed
    confirmed --> dismissed
    dismissed --> confirmed
```

- Agents create `planned` or `reported` only. They may never set `confirmed`, `verified` or `dismissed` (`403`), and never move an outcome with `confirmedAt` back to `planned` or `reported`; they may move their own unconfirmed outcome between `planned` and `reported`.
- An agent's outcome without a `contribution` is stored as `unknown`; the person's defaults to `human`. Likewise an activity the person records defaults to `humanInvolvement: primary`.
- `verified` requires at least one piece of evidence. When a verified outcome loses its last evidence it returns to `confirmed`.
- The person may set any status with `PATCH` (a requested `verified` on creation is stored as `confirmed`).
- Only `confirmed` and `verified` count as accomplished in summaries and context.

### Goal status

`open`, `achieved`, `revised`, `paused`, `let_go`, in any order. Entering `achieved` sets `achievedAt` (kept if already set); leaving it clears `achievedAt`. Each change writes a `status:<status>` audit entry, which summaries list under `goals`.

### Reflection status

`active` → `dismissed` (the person dismisses an interpretation) or `superseded` (the person corrects it: their words become a new `user` reflection with `supersedesId` pointing at the interpretation). Confirming an interpretation sets `reviewedAt` and keeps it attributed to the agent.

### Proposal status

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> accepted : person accepts, version unchanged
    pending --> rejected : person rejects
    pending --> stale : record changed or deleted before acceptance
```

On accept, the stored patch is validated again with the entity's patch schema and applied as the person. If the record's `version` differs from `baseVersion` the proposal becomes `stale` and accept returns `409`.

## Provenance and audit

- Every life record says who created it (`sourceType`, `sourceLabel`, `sourceTokenId`) and, where relevant, the caller's own id (`externalId`) and deduplication key.
- Every create, update, status change, proposal, corroboration, confirmation, dismissal and acceptance appends a `LifeChange` row with the actor type, the token's label and id, the action and the **names** of the changed fields. Values are not stored, so the audit trail holds no second copy of personal text. The one exception is the optional `summary` (up to 200 characters), currently filled only by a thread `PATCH`'s `changeNote`.
- `LifeChange` rows are deleted together with the record they describe (`purgeAudit`), along with any proposals about it. History never outlives a deletion.
- Agents read the trail through `changesSince` in `/api/life/context` (filtered to records they can see) and through a thread's `history`. The person's export includes the whole trail with token ids removed.

## Privacy model

- **Owner-scoped**: every query filters by `userId`.
- **Visibility** on threads, outcomes, activities, events, reflections and reviews:
  - `standard`: sessions and tokens with `life:read`.
  - `sensitive`: sessions and tokens that also hold `life:sensitive`.
  - `private`: sessions only, never tokens, whatever their scopes.
  Goals follow their thread. Records a token cannot see are `404` (looked up through the visibility filter first, so never `403`) and left out of lists, context, summaries, timeline, AI usage and `changesSince`. Their ids do not leak through links either: join-row includes are filtered by visibility (`visibleLinks` in `common.ts`), thread and domain counts count visible rows, a reflection's hidden thread reads as `threadId: null`, a list filter on a hidden thread is `404`, and an agent replacing links keeps the hidden ones.
- **Only the person changes visibility** of any record, through one guard (`assertAgentLeavesVisibility` in `common.ts`) used by every agent patch path.
- **Session writes are same-origin**: `assertSameOrigin` in `src/lib/life/http.ts` compares `Origin` with the configured app URL (`AUTH_URL`, `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL`; the `Host` header only when none is set) and otherwise requires `Sec-Fetch-Site: same-origin|none`. Forwarded-host headers are not trusted.
- **Bodies are read as a stream** and cut off with `413` as soon as they pass the limit, whatever `Content-Length` says.
- **Human-only actions**: confirm/verify/dismiss/correct/accept/reject, export, delete all data, settings, domain management other than creation, token management.
- **Not shared socially**: the friend feed, share links and friend profiles read only learning tables; life tables are not joined into them.
- **Logs**: unexpected errors log only the error name and code, never request bodies.
- **Inputs**: Zod-validated, length-capped, size-limited (256 KB default, 512 KB reviews, 1 MB batch); links must be http(s); Markdown is rendered without raw HTML.

Deliberate limits and open decisions are listed in [API.md, Known gaps](API.md#known-gaps).

## Time-zone model

- `User.timeZone` holds an IANA zone name; it defaults to `UTC` (also for every existing user after migration). The person changes it with `PATCH /api/life/settings`.
- `src/lib/life/time.ts` computes period bounds with `Intl.DateTimeFormat` only (no date library): it reads the wall clock in the zone, finds the Monday-start week, calendar month or calendar year, and converts the local midnights back to UTC instants, re-checking once across daylight-saving changes. Bounds are `[start, end)`.
- A `date=YYYY-MM-DD` query parameter is read as that calendar day (at local noon) in the person's zone.
- `from`, `to` and `since` query parameters are read in the person's zone (`parseLifeQueryDate`): a calendar `to` covers that whole day, month or year.
- Body dates are parsed in the person's zone (`parseLifeDate` in `time.ts`, applied through `parseInTimeZone` while the route's `parseBody` validates): an instant with `Z` or an offset is kept; an offset-less date-time is wall-clock time in the zone; a calendar day, month or year is local noon on that day. Query parameters `from`/`to`/`since` go through `parseLifeQueryDate` (see below).
- Summaries, AI usage, timeline year filters and default review end dates use the person's zone and say which zone they used.
- Context's `windowDays` is a rolling window in absolute time, not calendar days.
- The cloud server's own time zone never matters, except in the unchanged learning `GET /api/weekly-summary`, which still uses the server's week.

## Deletion and archival

| Operation | Effect |
| --- | --- |
| Archive a thread (`status: "archived"`) | Row kept; `archivedAt` set; hidden from default lists and "current" context |
| Archive a domain (`archived: true`) | Row kept; `archivedAt` set; hidden from default lists and context; its name becomes free again |
| Dismiss (outcome, thread, event, reflection) | Row kept with `dismissed` status/confirmation; left out of most views |
| Delete a thread | Row, its domain links, goals (with observations and evidence), its links to outcomes, activities and events, and the audit rows, proposals (with the proposals' own audit rows) and idempotency rows for the thread, its goals, their evidence and observations are deleted. Outcomes, activities and events stay; reflections stay with `threadId = null` |
| Delete a domain | Row and its links deleted; tagged records stay; reflections get `domainId = null` |
| Delete an outcome | Row, its links and its evidence deleted, with their audit rows and proposals |
| Delete an activity, event, reflection, review, goal or evidence | Row, links, audit rows, proposals and idempotency rows deleted (a goal takes its evidence's and observations' rows with it). Deleting a reflection that another supersedes clears the pointer |
| Delete all life data (`DELETE /api/life/data`) | Every life table for the user, the audit trail, proposals, life settings and life idempotency records (`AgentRequest` rows whose endpoint starts with `life:`), table by table in batches of 1,000 rows, each committed on its own, settings last. Re-running finishes an interrupted run. Learning data and the account stay |
| Delete the user | Cascades to everything |

Deletion is a hard delete. `purgeAudit` in `db.ts` is the one place single-record deletes clean up: `LifeChange` rows for the ids, their proposals and those proposals' `LifeChange` rows, and `AgentRequest` rows whose `resourceKey` is one of the ids. A batch's `AgentRequest` row stores a JSON list of results rather than one id, so it is kept until all life data is deleted; replaying that batch returns the original ids even if some were deleted since. Agents may delete only records their own token created, and for threads, outcomes and events only while still unconfirmed.

## Idempotency and deduplication design

Two different problems, two mechanisms:

**Idempotency** (one caller retrying one request). `withIdempotency` in `src/lib/life/db.ts`:

1. Looks up `(userId, endpoint, key)` in `AgentRequest`. If found with the same body hash, it loads and returns the stored record (`replayed`); a different hash is `409`; a record that no longer exists is `409`.
2. Otherwise, in one transaction, it inserts the `AgentRequest` row, creates the record and stores the record id in `resourceKey`.
3. If two requests race, the unique index rejects the second insert and the loser replays the winner.

The endpoint names are `life:threads:create`, `life:goals:create:<threadId>`, `life:outcomes:create`, `life:activities:create`, `life:events:create`, `life:reflections:create`, `life:reviews:create`, `life:evidence:create:outcome:<id>`, `life:evidence:create:goal:<id>`, `life:goals:observe:<goalId>` and `life:batch`. The body hash is a SHA-256 of a stable (key-sorted) serialisation of the *validated* input.

**Deduplication** (the same real-world fact reported more than once, possibly by different agents). Unique indexes `(userId, dedupeKey)` on outcomes, activities and events and `(userId, externalId)` on threads and reflections. The check runs inside the idempotent create, so a retry replays instead of deduplicating again:

- Outcomes: a match is corroborated (counter incremented, new evidence URLs attached, `corroborated` audit entry) and returned.
- Activities, events, threads, reflections: the existing record is returned unchanged.
- A match the actor cannot read (by visibility) is refused with `409` without returning or touching it.
- A unique-index race between two creators is caught and treated as a deduplication.
- Fuzzy matches are never merged: outcome creation returns `possibleDuplicates` (same normalised title within ±7 days) for the person to judge.

**Batch** (`src/lib/life/batch.ts`) runs every item in one transaction, applies the same deduplication per item, refuses repeated keys inside one batch, and stores the list of item results as the batch's idempotency record so a replay returns the same ids.

**Concurrency**: `version` plus `expectedVersion`/`If-Match` gives optimistic locking on updates; proposals carry `baseVersion` and go stale when the record moves.

## Learning and threads

Learning remains a first-class module with its own tables (`Curriculum`, `Phase`, `Topic`, `Note`, `TimeLog`), API (`/api/curriculums`, `/api/agent/context`, ...) and scopes (`learning:read`, `learning:write`). It was not folded into the generic life model.

The bridge is optional and one-directional:

- A `LifeThread` may set `curriculumId` to one of the person's curriculums. Its `type` then defaults to `learning`. Deleting the curriculum sets `curriculumId` to `null`; the thread stays.
- `/api/life/context` includes a `learning` section (active and paused curriculums, compact progress) for sessions and tokens with `learning:read`.
- Period summaries include learning minutes from `TimeLog`, curriculums touched and topics completed.
- Learning time logs are not copied into `LifeActivity`; an agent that wants effort to appear in AI usage should log a life activity as well.

## Ingestion contract for future integrations

**No integrations ship with Throughline.** There is no GitHub, calendar, fitness device, document, orchestration-tool or local-AI connector in this codebase, and nothing assumes or stores third-party credentials. The contract below is how an external integration (run by the person, as an agent with its own API token) should map its events onto the Agent API:

| Source (illustrative) | Maps to | `dedupeKey` / `externalId` pattern |
| --- | --- | --- |
| Code hosting: a release, a merged pull request | Outcome (`category: software`) with `github_release`/`github_commit` or `url` evidence; optionally an activity for the effort | `github:<owner>/<repo>:release:<tag>`, `github:<owner>/<repo>:pr:<number>` |
| Calendar: a trip, a move, a significant appointment | Life event (`travel`, `move`, `career`, ...), `timeframe` by date | `calendar:<calendar-id>:event:<event-id>` |
| Fitness device: a race finished, a personal best | Outcome (`personal_milestone` or `skill`); routine workouts rolled up into an occasional activity, or not ingested | `fitness:<provider>:activity:<id>` |
| Documents: a finished essay, a published piece | Outcome (`creative_work`) with `document` evidence | `docs:<provider>:doc:<id>:published` |
| Agent orchestration tools: a multi-agent run | Activity with `aiRuntimeMinutes`, `agentCount`, `tokenCount`, leaving `humanMinutes` blank unless known | `<tool>:run:<run-id>` |
| Local AI sessions | Activity; an interpretation as an agent reflection | `<tool>:session:<id>`; reflections use `externalId` |

Rules for every integration:

1. Authenticate with a person-issued token with the narrowest scopes (usually `life:write`).
2. Derive `dedupeKey` (outcomes, activities, events) or `externalId` (threads, reflections) from the source's own stable id, so re-syncs and other agents converge on one record.
3. Send an `Idempotency-Key` on every create, or one batch key per sync window through `POST /api/life/batch`.
4. Report, never confirm: outcomes arrive as `reported`, events and threads as `proposed`.
5. Ingest meaning, not telemetry; never put credentials or secrets in records.
6. Changes to existing records go through `PATCH` with `expectedVersion`, and usually become proposals.

[docs/examples/](examples/) has an illustrative GitHub-release-to-outcome mapping that runs against fictional data only.
