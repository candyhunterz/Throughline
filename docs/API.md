# Throughline Agent API V1

Throughline remains a normal authenticated Next.js app. These API routes expose the same learning state to external agents such as Hermes.

## Auth

All V1 routes except `GET /api/health` require authentication.

Supported auth methods:

- Existing Auth.js/NextAuth session cookie for the web app.
- User-owned API token with `Authorization: Bearer <token>` for external agents such as Hermes.

There is no machine OAuth, MCP server, cron, or Hermes implementation in V1.1.

API token scopes:

- `learning:read`: may call read endpoints such as `/api/agent/context`, `/api/curriculums`, and `/api/weekly-summary`.
- `learning:write`: may call read and mutation endpoints, including nested curriculum import, topic completion, note creation, and time logging.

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
