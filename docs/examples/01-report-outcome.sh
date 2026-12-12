#!/usr/bin/env bash
# Report an outcome with evidence and a dedupeKey derived from a stable source id.
# Fictional data only. Usage:
#   THROUGHLINE_TOKEN=tl_... ./01-report-outcome.sh
set -euo pipefail
: "${THROUGHLINE_TOKEN:?set THROUGHLINE_TOKEN to a token with life:write}"
BASE="${THROUGHLINE_URL:-http://localhost:3000}"

# The dedupeKey names the real-world fact; the Idempotency-Key names this request.
DEDUPE_KEY="github:acme/example-repo:release:v1.2.0"

curl -sS -X POST "$BASE/api/life/outcomes" \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: outcome:$DEDUPE_KEY" \
  -w '\nHTTP %{http_code}\n' \
  -d '{
    "title": "Released v1.2.0 of the tide-pool sketchbook app",
    "occurredAt": "2026-12-10T20:00:00Z",
    "category": "software",
    "contribution": "ai_assisted",
    "significance": "First release with offline sync",
    "impactKind": "project_delivered",
    "impactValue": 1,
    "impactUnit": "release",
    "dedupeKey": "github:acme/example-repo:release:v1.2.0",
    "sourceLabel": "Example release watcher",
    "evidence": [
      {
        "kind": "github_release",
        "title": "v1.2.0",
        "url": "https://github.example.test/acme/example-repo/releases/tag/v1.2.0"
      }
    ]
  }'

# Expect HTTP 201 with "status": "reported". Only the person can confirm it.
# Running this script again returns HTTP 200 with "deduplicated": true and adds a corroboration.
