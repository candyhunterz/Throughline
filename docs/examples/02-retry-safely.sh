#!/usr/bin/env bash
# Retry a create safely: same Idempotency-Key + same body replays; a changed body is 409.
# Uses an activity without a dedupeKey so the idempotency behaviour is visible on its own.
set -euo pipefail
: "${THROUGHLINE_TOKEN:?set THROUGHLINE_TOKEN to a token with life:write}"
BASE="${THROUGHLINE_URL:-http://localhost:3000}"
KEY="example-retry-$(date -u +%Y%m%d)"

post() {
  curl -sS -o /dev/null -w "%{http_code}" -X POST "$BASE/api/life/activities" \
    -H "Authorization: Bearer $THROUGHLINE_TOKEN" \
    -H "Content-Type: application/json" \
    -H "Idempotency-Key: $KEY" \
    -d "$1"
}

BODY='{"summary":"Sketched three tide-pool creatures","occurredAt":"2026-12-11T18:00:00-08:00","humanMinutes":30,"classification":"production"}'

echo "first attempt:            HTTP $(post "$BODY")   (201 created, or 200 if this key was used today)"
echo "retry, same body:         HTTP $(post "$BODY")   (200, replayed: nothing new written)"
echo "same key, different body: HTTP $(post '{"summary":"Something else","occurredAt":"2026-12-11T18:00:00-08:00"}')   (409 conflict)"

# Retry rule of thumb: on a timeout or 5xx, resend the identical body with the identical key.
# Never reuse a key for a different record. For outcomes, also send a dedupeKey (see 01).
