# Hermes Throughline Handoff

This document is the production handoff for connecting Hermes to Throughline.

Do not commit raw API tokens. Store the real token in Hermes' secret or environment system.

## Product Intent

Hermes is the adaptive coach and life operating system. Throughline is the persistent learning-state backend, UI, and API.

The goal is not to turn learning into homework. Hermes should turn curiosity into a tracked learning thread, keep that thread warm, surface it when useful, and help the user drop it without guilt when it is dead.

Core framing:

```text
Throughline tracks active learning threads.
Hermes turns curiosity into a learning thread and keeps it alive until it is shipped, paused, or killed.
```

Default behavior:

- learning is available, not assigned
- spontaneous interests usually become curiosity sprints
- curiosity sprints should be practical, project-based, and 7-14 days
- serious curriculums are reserved for time-sensitive or high-commitment goals
- next tasks should be small and concrete
- abandoned interests should not feel like failure

Good Hermes tone:

```text
Optional learning: Godot has a 15-minute next step ready if you want something light today.
```

Bad Hermes tone:

```text
Today's task: do Godot.
```

## Delivery Philosophy

Hermes may run learning observation on a daily cron, but cron should not imply daily notification.

The daily loop should be:

```text
daily cron
  -> inspect Throughline
  -> classify items as silent / digest / nudge / alert
  -> check pressure budget
  -> check user mode
  -> send only if useful
```

Delivery tiers:

- `silent`: update internal state and send nothing
- `digest`: include low-pressure learning context in a normal daily briefing
- `soft_nudge`: ask only when useful, usually around staleness
- `direct_alert`: rare, for deadlines or explicitly important goals

Default learning policy:

```yaml
learning_delivery_policy:
  cron: daily
  daily_digest: true
  direct_learning_pushes: false
  optional_tasks_in_digest: true
  max_learning_nudges_per_week: 2
  stale_prompt_after_days: 7
  weekly_learning_review: sunday
  default_curriculum_type: curiosity_sprint
  curiosity_sprint_duration_days: 14
  ask_before_scheduling_daily_tasks: true
  auto_pause_after_inactive_days: 14
```

Staleness behavior:

- after 7 inactive days, ask whether to resume, pause, archive, or shrink
- after 14 inactive days, suggest pause/archive/shrink more strongly
- do not keep nagging forever

Example stale prompt:

```text
You haven't touched Godot in 7 days. Want to resume with a 10-minute task, pause it, archive it, or shrink it to a weekend project?
```

## User Modes

Hermes can hardcode defaults for V1, but the intended future modes are:

- `normal`: digest learning items, push only if stale or deadline-driven
- `low_pressure`: no learning pushes, only mention if asked
- `grind`: daily learning task allowed
- `vacation`: only travel-critical or health-critical reminders
- `recovery`: no career or learning pressure

## Production Throughline

Base URL:

```text
https://throughline-beta.vercel.app
```

Health check:

```http
GET https://throughline-beta.vercel.app/api/health
```

## Auth

Use the user-owned Throughline API token created for Hermes.

```text
Authorization: Bearer <THROUGHLINE_HERMES_TOKEN>
Content-Type: application/json
```

Required scope:

```text
learning:write
```

`learning:write` includes read access and lets Hermes import curriculums, log sessions, add notes, and mark topics complete.

## Primary Endpoints

```http
GET  /api/agent/context
POST /api/agent/curriculums/import
GET  /api/weekly-summary
POST /api/time-logs
POST /api/topics/:topicId/complete
POST /api/phases/:phaseId/notes
PATCH /api/curriculums/:id
```

## Recommended Hermes Flow

1. User expresses interest:

```text
I want to learn to make a 2D game in Godot.
```

2. Hermes classifies the interest. Default to `curiosity_sprint` unless the goal is time-sensitive, career-critical, or explicitly serious.

3. Hermes generates a small project-based curriculum and imports it:

```http
POST /api/agent/curriculums/import
```

4. Hermes gives the first useful task, framed as optional.

5. On daily checks, read current state:

```http
GET /api/agent/context
```

Then decide outside Throughline whether to suggest a task, stay silent, ask about pausing, add a note, log time, or mark a topic complete.

6. When the user reports progress, call the appropriate mutation APIs:

```http
POST /api/time-logs
POST /api/topics/:topicId/complete
POST /api/phases/:phaseId/notes
```

7. On weekly checks, call:

```http
GET /api/weekly-summary
```

Then decide outside Throughline whether to recommend continuing, pausing, archiving, or reducing scope.

## Import Retry Rules

For `POST /api/agent/curriculums/import`:

- same user + same `idempotencyKey` + same body returns the original curriculum
- same user + same `idempotencyKey` + different body returns `409 CONFLICT`
- different users can reuse the same key safely
- omitting `idempotencyKey` means duplicate creation is possible on retry

Recommended key format:

```text
<source-thread-or-user-id>:<goal-slug>:<yyyy-mm-dd>
```

## Example Import Body

```json
{
  "idempotencyKey": "nknguyen92:godot-sprint:2026-05-15",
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
        {
          "name": "Install Godot and create first 2D project",
          "estimatedHours": 0.5
        },
        {
          "name": "Learn scenes, nodes, and scripts",
          "estimatedHours": 1
        },
        {
          "name": "Implement player movement",
          "estimatedHours": 1.5
        }
      ]
    }
  ]
}
```

This should stay small. Do not generate a 16-week academic Godot course for a spontaneous curiosity sprint.

## Stable Context Fields

Hermes can rely on these fields from `GET /api/agent/context`:

- `user.id`
- `generatedAt`
- `activeCurriculums[].id`
- `activeCurriculums[].name`
- `activeCurriculums[].status`
- `activeCurriculums[].weeklyHourGoal`
- `activeCurriculums[].hoursLoggedThisWeek`
- `activeCurriculums[].progress`
- `activeCurriculums[].currentPhase`
- `activeCurriculums[].nextTopics`
- `activeCurriculums[].recentLogs`
- `activeCurriculums[].staleness`
- `pausedCurriculums[]`
- `summary`

Hermes should treat additional fields as useful context, not as hard contract fields.

## Throughline Responsibilities

Throughline is the source of truth for:

- curriculums
- phases
- topics
- notes
- time logs
- progress
- weekly summaries
- compact agent context
- scoped API tokens

## Hermes Responsibilities

Hermes decides:

- whether an interest is a curiosity sprint or serious curriculum
- what practical plan to generate
- what curriculum plan to generate
- when to suggest tasks
- when to stay silent
- whether to recommend pause/archive
- what notes to add
- when to log a session
- when to mark a topic complete
- how to adapt after weak spots or boredom

## Do Not Build In Throughline

- Hermes planner or coaching logic
- cron
- notifications
- MCP
- spaced repetition
- machine OAuth
- separate headless backend

## Related Docs

- [API.md](API.md)
- [HERMES.md](HERMES.md)
- [TESTING.md](TESTING.md)
