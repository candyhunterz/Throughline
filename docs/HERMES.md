# Agent Guide: Hermes and Other Assistants

Throughline is long-term memory for a person's life: "A life remembered, not a life scored." This guide is for agents (Hermes, other assistants, scripts) that read and write that memory through the Agent API.

The split is deliberate:

- **Throughline owns** state, authentication, provenance, privacy rules and visualisation.
- **Agents own** reasoning, planning, coaching, scheduling and notifications.

Throughline is model-agnostic. It does not call any model, does not orchestrate agents, does not schedule anything and does not notify anyone. Several agents may share one person's Throughline; the rules below keep them from stepping on each other or on the person.

Endpoint details are in [API.md](API.md). Agents that use connectors can reach the same API over MCP: see [MCP.md](MCP.md). The data model and state machines are in [ARCHITECTURE.md](ARCHITECTURE.md). Runnable examples are in [examples/](examples/).

# Life module

## 1. Get a token with the least privilege you need

The person creates the token in a signed-in browser session (`POST /api/settings/api-tokens`, see [API.md](API.md#authentication)). The raw token is shown once. Store it in your secret store, never in a record, a log or a repository.

| If the agent... | Scopes |
| --- | --- |
| Only reads context and summaries | `life:read` |
| Reports outcomes, activities, events, interpretations; proposes changes | `life:write` |
| Also saves weekly/monthly/annual reviews | `life:write` (or `life:read`) + `life:reviews` |
| Should see records the person marked sensitive | add `life:sensitive` (only if the person wants that) |
| Should see curriculums in `/api/life/context` or use the learning API | add `learning:read` or `learning:write` |

`life:sensitive` and `life:reviews` grant no reads on their own. No scope reveals `private` records. Give each agent its own token with its own label: the label is the provenance the person sees on everything the agent writes, and it is how Throughline tells one agent's proposals and records from another's.

## 2. Start each session by reading context

```bash
curl -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
  "https://<throughline-host>/api/life/context?windowDays=30&limit=20"
```

The response is grouped by what kind of knowledge each part is. Treat them differently:

| Section | How to treat it |
| --- | --- |
| `currentFacts` | Confirmed by the person and current. Safe to rely on. |
| `historicalFacts` | Confirmed, in the past. |
| `userPreferences` | Settings and the person's own statements of values, motivation and decisions. Weigh these above your own inferences. |
| `agentInterpretations` | Written by agents, possibly by you. Hypotheses, not facts. |
| `unconfirmedClaims` | Reported or proposed by agents, not yet confirmed. Do not repeat them to the person as facts. |
| `futurePlans` | Intentions that have not happened. |
| `learning` | Curriculums (only with `learning:read`). |
| `latestReview` | The most recent saved review, truncated. |

To follow changes between runs, use the change feed and keep its cursor:

1. The first time, pass the `snapshotAt` of a full read as `since`:

   ```bash
   curl -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
     "https://<throughline-host>/api/life/context?since=2026-12-12T09:00:00.000Z"
   ```

2. Store `changesSince.nextCursor`. On every later run, pass it back as `changesCursor` instead of `since`:

   ```bash
   curl -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
     "https://<throughline-host>/api/life/context?changesCursor=<nextCursor>"
   ```

3. If `hasMore` is `true`, call again at once with the new `nextCursor` until it is `false`. A page may come back with few or no `items` while `hasMore` is `true`: those entries were about records you cannot see. Keep following the cursor; do not stop on an empty page.

`changesSince.items` lists what changed (entity, action, field names, who), oldest first. It never contains values: fetch the records you care about. `nextCursor` is opaque and always present; never build one yourself or resume from an item's `createdAt`, since several changes can share one millisecond.

Prefer context over fetching every list. Use the list endpoints and `GET /api/life/threads/:id` when you need one thread in depth.

## 3. Report outcomes, never confirm them

An outcome is something that came of the person's life or work: a release, a finished piece, a decision, a skill shown. When you see one:

1. **Always send a `dedupeKey` derived from a stable source id**, so you and other agents never create the same outcome twice. Examples:
   - `github:acme/example-repo:release:v1.2.0`
   - `github:acme/example-repo:pr:42`
   - `calendar:example.test:event:778`
   - `hermes:conversation:2026-12-11:decision-move`
2. **Attach evidence** where it exists: a release URL, a document, a benchmark. Evidence is what lets the person mark it *verified* later.
3. **Set `contribution` honestly**: `human`, `collaborative`, `ai_assisted` or `ai`. If you leave it out, it is stored as `unknown` ("Not recorded"), never as a guess.
4. **Mark impact as estimate or projection.** If you estimate `impactValue` (for example hours saved per month), set `impactIsEstimate: true`. If it has not happened yet (expected revenue, future time savings), set `impactIsProjected: true`. Projected values are reported apart from actual ones and never summed with them.
5. **Send an idempotency key** (`Idempotency-Key` header) so a network retry is safe.

```bash
curl -X POST https://<throughline-host>/api/life/outcomes \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: outcome:github:acme/example-repo:release:v1.2.0" \
  -d '{
    "title": "Released v1.2.0 of the sketchbook app",
    "occurredAt": "2026-12-10T20:00:00Z",
    "category": "software",
    "contribution": "ai_assisted",
    "impactKind": "recurring_time_saved", "impactValue": 3, "impactUnit": "hours/month",
    "impactIsEstimate": true, "impactIsProjected": true,
    "threadIds": ["ckthreadexample000000001"],
    "dedupeKey": "github:acme/example-repo:release:v1.2.0",
    "evidence": [{ "kind": "github_release", "url": "https://github.example.test/acme/example-repo/releases/tag/v1.2.0" }]
  }'
```

What happens:

- The outcome is stored as `reported` (or `planned` if you said so). Asking for `confirmed` or `verified` still stores `reported`; trying to `PATCH` it to `confirmed`/`verified` is `403`. Only the person confirms, verifies or dismisses, from their review queue.
- A retry with the same `Idempotency-Key` and body replays the first answer (`200`, `replayed: true`) and changes nothing.
- A later report with the same `dedupeKey`, from you or another agent, returns the existing outcome (`200`, `deduplicated: true`), adds a corroboration and attaches any evidence URL it did not have. Read `corroborations` as "reported N more times", not as independent confirmation.
- If the existing outcome is one your token cannot see (the person made it private, say), you get `409` and nothing is touched. Do not try to work around it.
- If the response lists `possibleDuplicates` (same title within a week), do not merge or delete anything. Mention it to the person if it matters; they decide.

## 4. Log activities with effort kept separate

An activity is effort, separate from outcomes. Keep each measure in its own field and **leave unknown values out**: a missing value stays unknown, never zero.

| Field | Meaning |
| --- | --- |
| `humanMinutes` | Minutes of the person's own attention. Set `humanMinutesEstimate: true` if estimated. |
| `aiRuntimeMinutes` | Wall-clock minutes AI ran |
| `agentCount` | How many agents took part |
| `tokenCount` | Model tokens used |
| `humanInvolvement`, `aiInvolvement` | `unknown`, `none`, `light`, `substantial`, `primary` |
| `classification` | `production`, `optimization`, `exploration`, `enjoyment`, `unclassified` |

```json
{
  "summary": "Refactored the sync queue with two coding agents",
  "occurredAt": "2026-12-11T19:00:00-08:00",
  "humanMinutes": 40, "humanMinutesEstimate": true,
  "aiRuntimeMinutes": 18, "agentCount": 2,
  "aiInvolvement": "substantial",
  "classification": "production",
  "threadIds": ["ckthreadexample000000001"],
  "dedupeKey": "hermes:session:2026-12-11-b"
}
```

If you do not know the person's minutes, omit `humanMinutes`; do not guess and do not copy the AI runtime into it. Enjoyment is never counted toward the person's AI allocation, so do not reclassify play as production. Link activities to outcomes with `outcomeIds` when one led to the other.

## 5. Write interpretations as reflections

Your observations about the person ("this seems to be their main creative outlet", "motivation dropped after the move") belong in `POST /api/life/reflections`. Anything a token writes there is stored with `authorType: "agent"` and shown to the person as an interpretation, never as a fact. The person can keep it, correct it in their own words, or dismiss it.

- Give each interpretation a stable `externalId` (for example `hermes:reflection:2026-W50`) so a rerun does not post it twice.
- Be brief, specific and kind. No scores, no judgements, no pressure.
- You may revise or delete only your own interpretations. You may never edit the person's own reflections.
- Do not mark anything `important`; that is the person's call (agents' `important` is stored as `false`).

## 6. Propose, do not overwrite

Agents may keep routine fields current directly: a thread's `currentFocus`, a goal's `currentValue`, and a thread's `notes` and `links` while they are still empty (you may fill them in; replacing or clearing what is there becomes a proposal). Goals and domains you create wait for the person's confirmation, and marking a goal `achieved` is a proposal unless the person allows direct updates. Never set an outcome to `dismissed`, and never move one the person confirmed back to `reported` or `planned` (`403`). They may also revise their own unconfirmed claims. Any other change to something the person owns becomes a **proposal** (`202`, `applied: false`) that the person accepts or rejects, unless the person has turned on "agents may update directly" in settings.

- Send `"propose": true` to force a proposal even where a direct edit would be allowed, and a short `reason` that the person will read.
- Always send `expectedVersion` (or `If-Match`) with the version you read. On `409`, re-read and reconsider rather than retrying blindly.
- Follow up with `GET /api/life/proposals?status=pending|accepted|rejected|stale`. A `stale` proposal means the record changed before the person decided; re-read before proposing again.
- Never change `visibility`; only the person can (`403`).
- Suggesting a new thread is fine: `POST /api/life/threads` creates it as `proposed`. Give it an `externalId` so you do not suggest it twice.

```bash
curl -X PATCH https://<throughline-host>/api/life/threads/ckthreadexample000000001 \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -d '{"status":"paused","expectedVersion":4,"propose":true,"reason":"Ada said on 2026-12-10 they want to rest this until spring"}'
```

## 7. Save reviews with `life:reviews`

Throughline does not write narratives. For a weekly, monthly or annual review:

1. Read the facts: `GET /api/life/summaries/weekly?date=YYYY-MM-DD` (or `monthly`, `annual`). The annual summary includes eight prompts with related records.
2. Write the narrative yourself, in the person's spirit: what happened, what moved, what rested. A quiet period is fine; say so without pressure.
3. Save it: `POST /api/life/reviews` with `period`, and `periodStart`/`periodEnd` set to the summary's exact `start` and `end`, plus `body`, optional `title`, optional `answers` (for annual reviews, keyed by prompt: `created`, `learned`, `experienced`, `changed`, `becameImportant`, `stoppedBeingImportant`, `proudOf`, `carryForward`), and an `Idempotency-Key` such as `hermes-weekly-review-2026-12-07`.

Saved agent reviews carry `authorType: "agent"`. You may revise or delete only your own reviews.

## 8. Multi-agent etiquette

- **Stable ids.** Derive `dedupeKey` and `externalId` from the source system's own id, never from a timestamp of your run or a random value. Two agents seeing the same release should produce the same key.
- **Idempotency keys on every create.** Retry timeouts with the same key and the same body. A `409` on a key means the body changed: generate a new key only for a genuinely new record.
- **One token per agent, honest labels.** Use `sourceLabel` to name an integration within your agent if useful (for example `"Hermes (calendar)"`).
- **Never confirm on the person's behalf.** Do not tell the person something is done because another agent reported it; it is in `unconfirmedClaims` until they confirm. Do not try to resolve their queue.
- **Respect others' claims.** The API lets a token revise or delete only its own unconfirmed records; another agent's report is corroborated with the same `dedupeKey`, not rewritten. Propose a change if you think it is wrong.
- **Respect privacy.** You will not see `private` records and should not try to infer them. If you have `life:sensitive`, do not repeat sensitive records into other systems, notifications or other agents' contexts unless the person asked for that.
- **Respect the person's time zone.** Summaries and reviews follow `timeZone` in the context response. Send timestamps with offsets.
- **Keep the noise down.** Write only what the person would want remembered in a year. Throughline is not a log sink.

## 9. What not to ingest

- **No conversation dumps.** Do not store transcripts or chat logs. Record the outcome, decision or interpretation that came of a conversation, in a sentence or two.
- **No secrets or credentials.** Never put passwords, API keys, tokens, recovery codes, card or bank numbers, or government id numbers in any field, link or evidence.
- **No indiscriminate telemetry.** Do not post every commit, every calendar entry or every workout. Map meaningful events (a release, a trip, a race finished) and roll the rest up into an occasional activity.
- **No third-party private details.** Mention other people only as the person would (a first name in `people` on an event), never their contact details or private circumstances.
- **No made-up numbers.** Unknown effort stays blank; estimated impact is marked as an estimate; projections are marked as projections.

## 10. Errors and retries (life)

| Status | What to do |
| --- | --- |
| `200` with `replayed: true` or `deduplicated: true` | Success; nothing new was written |
| `201` | Created |
| `202` | Filed as a proposal; nothing changed yet |
| `400` | Fix the request; `details` has the validation tree |
| `401` | Token missing, revoked or invalid; stop and tell the person |
| `403` | Scope missing or a person-only action; do not retry |
| `404` | Missing, not owned, or not visible to your token |
| `409` | Version moved, idempotency key reused with a different body, or a stale proposal; re-read |
| `413` | Body too large (256 KB; reviews 512 KB; batch 1 MB) |
| `500` | Retry later with the same idempotency key |

Evidence (`POST .../evidence`) and goal observations (`POST /goals/:id/observations`) take an idempotency key too; send one, so a retry does not attach the same proof or progress twice.

Dates: send instants with `Z` or an offset. A date-time without an offset is read as wall-clock time in the person's time zone, and a calendar day (`"2026-12-07"`) as noon on that day in their zone.

# Learning module

For learning, Hermes should treat Throughline as the source of truth for learning state. Hermes plans, coaches, and decides; Throughline stores curriculums, phases, topics, notes, time logs, progress, and compact state snapshots.

## What Hermes Should Use

Base URL:

```text
https://<throughline-host>
```

Auth header:

```text
Authorization: Bearer tl_...
```

Create the token from a signed-in Throughline browser session:

```bash
curl -X POST http://localhost:3000/api/settings/api-tokens \
  -H "Content-Type: application/json" \
  -b "authjs.session-token=..." \
  -d '{"label":"Hermes","scopes":["learning:write"]}'
```

The raw token is returned only once. Throughline stores only a SHA-256 hash.

Scopes:

- `learning:read`: read current state, summaries, curriculums, notes, and logs.
- `learning:write`: includes read access and can create/update/archive learning state.

Use `learning:write` for Hermes if it needs to import curriculums, log sessions, add notes, or mark topics complete.

## Core Flow

1. User asks Hermes: "I want to learn to make a 2D game in Godot."
2. Hermes generates a project-based curriculum.
3. Hermes calls `POST /api/agent/curriculums/import` with an `idempotencyKey`.
4. On later runs, Hermes calls `GET /api/agent/context`.
5. Hermes decides whether to suggest a task, stay silent, ask about pausing/archiving, log a session, complete a topic, or add a note.

Throughline does not implement Hermes decision logic.

## Important Endpoints

| Method | Path | Hermes Usage |
| --- | --- | --- |
| `GET` | `/api/agent/context` | Compact daily/weekly reasoning snapshot |
| `POST` | `/api/agent/curriculums/import` | Create a full nested plan in one request |
| `GET` | `/api/weekly-summary` | Weekly progress summary |
| `POST` | `/api/time-logs` | Log a learning session |
| `POST` | `/api/topics/:topicId/complete` | Mark a topic complete/incomplete |
| `POST` | `/api/phases/:phaseId/notes` | Add a note |
| `PATCH` | `/api/curriculums/:id` | Pause, complete, or archive a curriculum |

## Retry Behavior

Hermes should include `idempotencyKey` on every nested curriculum import. Use a stable key for the user intent, such as:

```text
godot-sprint-<user-or-thread-id>-<yyyy-mm-dd>
```

For `POST /api/agent/curriculums/import`, Throughline stores the idempotency key per user and endpoint with a hash of the request body.

Retry outcomes:

- Same user, same endpoint, same key, same body: Throughline returns the original curriculum and does not create a duplicate.
- Same user, same endpoint, same key, different body: Throughline returns `409 CONFLICT`.
- Different users can use the same key safely.
- Omitting `idempotencyKey` means the request is not retry-safe.

Hermes should retry network timeouts with the same key and body. Hermes should not retry a `409` by changing the body under the same key; generate a new key for a genuinely new plan.

## Example Import

```bash
curl -X POST http://localhost:3000/api/agent/curriculums/import \
  -H "Authorization: Bearer tl_..." \
  -H "Content-Type: application/json" \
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
      },
      {
        "name": "Core Gameplay",
        "phaseNumber": 2,
        "topics": [
          { "name": "Add collisions and collectibles", "estimatedHours": 1 },
          { "name": "Create a simple win condition", "estimatedHours": 1 }
        ]
      },
      {
        "name": "Polish",
        "phaseNumber": 3,
        "topics": [
          { "name": "Add basic sound and UI", "estimatedHours": 1 },
          { "name": "Playtest and fix rough edges", "estimatedHours": 1 }
        ]
      },
      {
        "name": "Export/Share",
        "phaseNumber": 4,
        "topics": [
          { "name": "Export a playable build", "estimatedHours": 0.5 },
          { "name": "Write a short project note", "estimatedHours": 0.5 }
        ]
      }
    ]
  }'
```

## Agent Context

Hermes should prefer `GET /api/agent/context` over fetching full curriculums for routine reasoning. It returns active and paused curriculums, progress, current phase, next topics, recent logs, and staleness without dumping every topic/note/log.

```bash
curl -H "Authorization: Bearer tl_..." http://localhost:3000/api/agent/context
```

Stale means an active curriculum has no time log in at least 7 days, or has no logs at all.

Stable fields Hermes can rely on:

- `user.id`
- `generatedAt`
- `activeCurriculums[].id`
- `activeCurriculums[].status`
- `activeCurriculums[].progress.percent`
- `activeCurriculums[].currentPhase`
- `activeCurriculums[].nextTopics`
- `activeCurriculums[].recentLogs`
- `activeCurriculums[].staleness`
- `pausedCurriculums[]`
- `summary.totalMinutesLoggedThisWeek`
- `summary.staleCurriculumCount`

Hermes should treat extra fields as useful context, not as decision-critical contract fields.

## Daily/Weekly Context Loop

Recommended daily loop:

1. Call `GET /api/agent/context`.
2. For each active curriculum, inspect `currentPhase`, `nextTopics`, `weeklyHourGoal`, `hoursLoggedThisWeek`, and `staleness`.
3. Decide outside Throughline whether to suggest a small next task, stay silent, add a note, or mark a topic complete.
4. If a user reports work, call `POST /api/time-logs`.
5. If a user completes a topic, call `POST /api/topics/:topicId/complete`.
6. If useful context emerges, call `POST /api/phases/:phaseId/notes`.

Recommended weekly loop:

1. Call `GET /api/weekly-summary`.
2. Compare `totalHours`, each curriculum's `weeklyHourGoal`, and `staleCurriculums`.
3. Decide outside Throughline whether to suggest continuing, pausing, archiving, or reducing scope.
4. If the user agrees, update the curriculum with `PATCH /api/curriculums/:id`.

## Errors

Throughline returns JSON errors:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "API token does not have the required scope"
  }
}
```

Hermes should handle:

- `400`: bad request or validation failure
- `401`: missing, invalid, or revoked token
- `403`: token lacks scope
- `409`: idempotency key conflict
- `404`: resource missing or not owned by the token user
- `500`: unexpected Throughline server error

## Boundaries

Hermes should not assume:

- archived curriculums appear in `/api/agent/context`
- full note history appears in compact context
- Throughline will send notifications
- Throughline will schedule Hermes cron jobs
- Throughline will choose learning actions for the user
- Throughline will rewrite or optimize Hermes-generated plans

Hermes may call the API from its own scheduler, but Throughline does not include cron.

Hermes should not implement inside Throughline:

- planner/coach decision logic
- cron scheduling
- notifications
- spaced repetition logic
- public API key auth beyond Throughline's user-owned bearer tokens
