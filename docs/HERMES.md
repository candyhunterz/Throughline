# Hermes Integration Guide

Hermes should treat Throughline as the source of truth for learning state. Hermes plans, coaches, and decides; Throughline stores curriculums, phases, topics, notes, time logs, progress, and compact state snapshots.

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

Hermes may call the API from its own scheduler, but Throughline V1.1 does not include cron.

Hermes should not implement inside Throughline:

- planner/coach decision logic
- cron scheduling
- notifications
- MCP tools
- spaced repetition logic
- public API key auth beyond Throughline's user-owned bearer tokens
