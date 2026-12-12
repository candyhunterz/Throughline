# Connecting agents over MCP

Throughline has one MCP endpoint, for agents that reach tools as connectors (for example
Muse, or any app with a "custom connector" or "MCP server" setting):

```
https://<throughline-host>/api/mcp
```

It speaks MCP over Streamable HTTP, statelessly, with JSON responses. Every tool is a thin
call to the [Life API](API.md) route of the same purpose, made with the connecting agent's
own API token. Scopes, visibility, validation, time zones, idempotency, deduplication,
proposals and size limits are therefore exactly those of the HTTP API; the endpoint adds no
access of its own.

## Connect an agent

1. **Deploy Throughline over HTTPS** with the life migrations applied (see
   [DEPLOYMENT.md](DEPLOYMENT.md)). An agent in the cloud cannot reach `localhost`.
2. **Create a token for the agent** in Settings → Agent access. Label it with the agent's
   name (for example `Muse`); the label is the provenance the person sees on everything the
   agent writes. Pick the least scope it needs:

   | The agent should... | Scopes |
   | --- | --- |
   | Read context, threads, outcomes, summaries | `life:read` |
   | Also report outcomes, activities, events, interpretations; propose changes | `life:write` |
   | Also save weekly/monthly/annual reviews | add `life:reviews` |
   | See records marked sensitive | add `life:sensitive` (only if the person wants that) |

   The raw token is shown once. Never put it in a record, a log or a repository.
3. **Add the connector in the agent.** Give it the server URL above and the token as its
   credential, sent as `Authorization: Bearer <token>`. For Muse, for example: ask it to
   build a custom connector whose MCP server is `https://<throughline-host>/api/mcp`, and
   give it the token when it asks for a credential.

To cut an agent off, revoke its token in Settings. The next call fails with `401`.

## What an agent can and cannot do

`tools/list` shows only the tools the token's scopes allow.

| Reading (`life:read`) | Writing (`life:write`) |
| --- | --- |
| `get_context` (start here; follow changes with `changesCursor`) | `create_thread` (marked proposed until the person confirms) |
| `list_threads`, `get_thread`, `list_domains` | `update_thread` (routine fields apply; important fields become a proposal) |
| `list_outcomes`, `get_outcome` | `report_outcome` (stored as `reported`), `update_outcome`, `add_outcome_evidence` |
| `list_activities`, `list_events`, `list_reflections` | `record_activity`, `record_event`, `add_reflection` (labelled as the agent's) |
| `get_goal`, `get_summary`, `get_timeline` | `create_goal`, `add_goal_observation`, `suggest_domain` |
| `list_reviews`, `list_proposals`, `get_ai_usage` | `ingest_batch` (up to 100 items) |
| | `save_review` (needs `life:reviews`) |

Only the person, in the web app, can confirm or verify outcomes, accept or reject proposals,
change settings, manage tokens, export, or delete data. No tool deletes anything. `private`
records never reach an API token, over MCP or HTTP.

Tool errors (validation, not found, conflicts, scope) come back as a tool result with
`isError: true` and the API's error envelope as text. A change that became a proposal comes
back as a normal result with `"applied": false` and the proposal.

The server's `instructions` (sent on `initialize`) and each tool's description repeat the
rules in [HERMES.md](HERMES.md): read context first, treat interpretations and unconfirmed
claims as hypotheses, send a `dedupeKey` from a stable source id and an `idempotencyKey`
on writes you may retry.

## Try it with curl

```bash
TOKEN=tl_...   # an API token with life:read
curl -s https://<throughline-host>/api/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_context","arguments":{"windowDays":30,"limit":10}}}'
```

## Limits

- **Bearer tokens only.** There is no OAuth sign-in yet, so apps that only connect through
  OAuth (some chat apps require it) cannot add Throughline as a connector. Agents that accept
  a credential or custom header, such as Muse, can.
- **No token in the URL.** Some connector setups put a key in the path when they offer "no
  authentication"; Throughline does not support that, because URLs end up in logs and
  history.
- **Browser sessions are refused** on `/api/mcp`, so a web page cannot drive it with the
  person's cookie.
- **Stateless.** No sessions, no server-sent events and no notifications: the agent calls
  `get_context` with its `changesCursor` to see what changed.
- **Life only.** Learning curriculums appear in `get_context` with `learning:read`; the
  learning API has no MCP tools.
