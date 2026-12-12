#!/usr/bin/env bash
# Read compact context, keep snapshotAt, then poll for changes since that snapshot.
# Requires jq.
set -euo pipefail
: "${THROUGHLINE_TOKEN:?set THROUGHLINE_TOKEN to a token with life:read}"
BASE="${THROUGHLINE_URL:-http://localhost:3000}"
STATE_FILE="${STATE_FILE:-.throughline-snapshot}"
command -v jq >/dev/null || { echo "this example needs jq"; exit 1; }

get() { curl -sS -f -H "Authorization: Bearer $THROUGHLINE_TOKEN" "$BASE$1"; }

if [ ! -s "$STATE_FILE" ]; then
  echo "== first run: full context"
  ctx="$(get "/api/life/context?windowDays=30&limit=20")"
  echo "$ctx" | jq '{
    timeZone,
    currentThreads: [.currentFacts.threads[] | {id, title, status, currentFocus}],
    unconfirmedOutcomes: [.unconfirmedClaims.outcomes[] | {id, title, sourceLabel}],
    interpretations: (.agentInterpretations | length),
    plannedEvents: [.futurePlans.events[] | {title, startDate}]
  }'
else
  since="$(cat "$STATE_FILE")"
  echo "== changes since $since"
  ctx="$(get "/api/life/context?since=$since&limit=20")"
  echo "$ctx" | jq '.changesSince | {hasMore, items: [.items[] | {entityType, entityId, action, fields, actorLabel, createdAt}]}'
  # If hasMore is true, continue from the last item instead of snapshotAt.
  if [ "$(echo "$ctx" | jq -r '.changesSince.hasMore')" = "true" ]; then
    echo "$ctx" | jq -r '.changesSince.items[-1].createdAt' > "$STATE_FILE"
    exit 0
  fi
fi

echo "$ctx" | jq -r '.snapshotAt' > "$STATE_FILE"
echo "saved snapshotAt to $STATE_FILE"
