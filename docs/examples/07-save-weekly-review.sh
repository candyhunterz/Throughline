#!/usr/bin/env bash
# Read last week's structured summary, write a narrative (here: a fixed fictional one)
# and save it as a weekly review. Needs life:read + life:reviews. Requires jq.
set -euo pipefail
: "${THROUGHLINE_TOKEN:?set THROUGHLINE_TOKEN to a token with life:read and life:reviews}"
BASE="${THROUGHLINE_URL:-http://localhost:3000}"
DAY="${REVIEW_DAY:-2026-12-07}"   # any day in the week to review
command -v jq >/dev/null || { echo "this example needs jq"; exit 1; }

summary="$(curl -sS -f -H "Authorization: Bearer $THROUGHLINE_TOKEN" "$BASE/api/life/summaries/weekly?date=$DAY")"
start="$(echo "$summary" | jq -r '.start')"
end="$(echo "$summary" | jq -r '.end')"
accomplished="$(echo "$summary" | jq '.outcomes.accomplished | length')"
quiet="$(echo "$summary" | jq -r '.quiet')"

if [ "$quiet" = "true" ]; then
  body="A quiet week. Nothing needs catching up."
else
  body="This week held $accomplished confirmed outcome(s). The sketchbook app moved forward in short evening sessions."
fi

# Use the summary's exact start/end so the review lines up with the person's time zone.
jq -n --arg start "$start" --arg end "$end" --arg body "$body" \
  '{period: "weekly", periodStart: $start, periodEnd: $end, title: "Week in review", body: $body}' |
curl -sS -X POST "$BASE/api/life/reviews" \
  -H "Authorization: Bearer $THROUGHLINE_TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: example-weekly-review:$start" \
  -w '\nHTTP %{http_code}\n' \
  --data-binary @-

# The Idempotency-Key makes a retry of this exact review safe. If the narrative changes
# later, the same key with a new body is a 409: revise the saved review with
# PATCH /api/life/reviews/:id instead of posting a second one.
