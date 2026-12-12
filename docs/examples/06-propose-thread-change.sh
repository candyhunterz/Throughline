#!/usr/bin/env bash
# Propose a change to a thread instead of overwriting it. Requires jq.
#   THREAD_ID=ck... THROUGHLINE_TOKEN=tl_... ./06-propose-thread-change.sh
set -euo pipefail
: "${THROUGHLINE_TOKEN:?set THROUGHLINE_TOKEN to a token with life:write}"
: "${THREAD_ID:?set THREAD_ID to a thread id from /api/life/context}"
BASE="${THROUGHLINE_URL:-http://localhost:3000}"
command -v jq >/dev/null || { echo "this example needs jq"; exit 1; }

read_version() {
  curl -sS -f -H "Authorization: Bearer $THROUGHLINE_TOKEN" "$BASE/api/life/threads/$THREAD_ID" | jq -r '.thread.version'
}
version="$(read_version)"

echo "== routine field (currentFocus): applies directly, HTTP 200"
curl -sS -X PATCH "$BASE/api/life/threads/$THREAD_ID" \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -H "If-Match: \"$version\"" \
  -w '\nHTTP %{http_code}\n' -o /dev/null \
  -d '{"currentFocus":"Collect beta feedback"}'

echo "== important field (status): filed as a proposal, HTTP 202"
version="$(read_version)"
curl -sS -X PATCH "$BASE/api/life/threads/$THREAD_ID" \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -w '\nHTTP %{http_code}\n' \
  -d "{\"status\":\"paused\",\"expectedVersion\":$version,\"propose\":true,\"reason\":\"Ada Example said on 2026-12-10 they want to rest this until spring\"}"

echo "== proposals this token filed"
curl -sS -H "Authorization: Bearer $THROUGHLINE_TOKEN" "$BASE/api/life/proposals?status=pending" | jq '.items[] | {id, entityType, patch, status}'

# A 409 means the thread changed since it was read: re-read and reconsider.
# "propose": true files a proposal even where the change could apply directly
# (for example on a thread an agent created that the person has not confirmed yet).
