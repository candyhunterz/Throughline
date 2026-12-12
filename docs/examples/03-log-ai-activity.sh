#!/usr/bin/env bash
# Log an AI-assisted activity with each effort measure in its own field.
# Unknown values are left out (they stay null), never sent as 0.
set -euo pipefail
: "${THROUGHLINE_TOKEN:?set THROUGHLINE_TOKEN to a token with life:write}"
BASE="${THROUGHLINE_URL:-http://localhost:3000}"

curl -sS -X POST "$BASE/api/life/activities" \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: example-orchestrator:run:run-0042" \
  -w '\nHTTP %{http_code}\n' \
  -d '{
    "summary": "Two coding agents refactored the sync queue while Ada Example reviewed",
    "occurredAt": "2026-12-11T19:00:00-08:00",
    "humanMinutes": 40,
    "humanMinutesEstimate": true,
    "aiRuntimeMinutes": 18,
    "agentCount": 2,
    "tokenCount": 420000,
    "humanInvolvement": "substantial",
    "aiInvolvement": "substantial",
    "classification": "production",
    "evidenceUrl": "https://github.example.test/acme/example-repo/pull/42",
    "dedupeKey": "example-orchestrator:run:run-0042",
    "sourceLabel": "Example orchestrator"
  }'
