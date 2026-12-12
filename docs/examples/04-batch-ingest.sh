#!/usr/bin/env bash
# Ingest several records in one all-or-nothing transaction (max 100 items, 1 MB).
# One batch idempotency key per sync window makes the whole sync retry-safe.
set -euo pipefail
: "${THROUGHLINE_TOKEN:?set THROUGHLINE_TOKEN to a token with life:write}"
BASE="${THROUGHLINE_URL:-http://localhost:3000}"

curl -sS -X POST "$BASE/api/life/batch" \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
  -H "Content-Type: application/json" \
  -w '\nHTTP %{http_code}\n' \
  -d '{
    "idempotencyKey": "example-sync:2026-12-11",
    "sourceLabel": "Example sync",
    "items": [
      {
        "type": "activity",
        "data": {
          "summary": "Evening session on offline sync",
          "occurredAt": "2026-12-11T19:00:00-08:00",
          "humanMinutes": 50,
          "aiRuntimeMinutes": 12,
          "agentCount": 1,
          "classification": "production",
          "dedupeKey": "example-sync:session:2026-12-11-a"
        }
      },
      {
        "type": "outcome",
        "data": {
          "title": "Offline sync works on Android",
          "occurredAt": "2026-12-11T21:30:00-08:00",
          "category": "software",
          "contribution": "collaborative",
          "dedupeKey": "github:acme/example-repo:pr:42",
          "evidence": [{ "kind": "url", "title": "PR 42", "url": "https://github.example.test/acme/example-repo/pull/42" }]
        }
      },
      {
        "type": "event",
        "data": {
          "title": "Weekend trip to Seaside Example",
          "startDate": "2027-01-16T09:00:00-08:00",
          "endDate": "2027-01-17T18:00:00-08:00",
          "eventType": "travel",
          "dedupeKey": "calendar:example.test:event:778"
        }
      },
      {
        "type": "reflection",
        "data": {
          "body": "Most progress this week came in short evening sessions rather than long weekend blocks.",
          "kind": "observation",
          "externalId": "example-sync:reflection:2026-W50"
        }
      }
    ]
  }'

# Expect {"replayed": false, "results": [...], "counts": {...}}.
# Sending it again returns the same ids with every status "replayed".
# If any item is invalid, nothing is written and the message names "Item <index>".
