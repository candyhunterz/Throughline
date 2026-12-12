# Life API examples

Small, copyable examples of an external agent writing to and reading from the Throughline Life API. Every name, address and repository in them is made up (`Ada Example`, `example.test`, `acme/example-repo`).

They are illustrations, not shipped integrations. Throughline itself does not connect to GitHub or any other service. `github-release-to-outcome.ts` only shows how *your* agent could map an event it already has into an outcome.

The full reference is in [../API.md](../API.md#life-api). Agent etiquette is in [../HERMES.md](../HERMES.md).

## Setup

1. Sign in to Throughline and create an API token in Settings. Give it only the scopes the example needs (see the table below). A token created through `POST /api/settings/api-tokens` without a `scopes` list gets only `learning:read`, which is not enough for the Life API.
2. Export the token and, if the app is not on `http://localhost:3000`, the base URL:

```bash
export THROUGHLINE_TOKEN="tl_..."                 # placeholder; never commit a real token
export THROUGHLINE_URL="http://localhost:3000"    # optional
```

Requirements:

- `bash` and `curl` for the shell scripts.
- `jq` for scripts 05, 06 and 07.
- Node 22.18 or newer for the `.ts` files, which run directly with Node's built-in type stripping (`node docs/examples/ingest.ts`). On older Node 22 versions add `--experimental-strip-types`. Node may print a `MODULE_TYPELESS_PACKAGE_JSON` warning; it is harmless.

## What each example does

| File | What it shows | Scopes |
| --- | --- | --- |
| `01-report-outcome.sh` | Report an outcome with evidence, a `dedupeKey` and an `Idempotency-Key`. | `life:write` |
| `02-retry-safely.sh` | Send the same request twice with the same key and body; the second is a replay (`200`), not a duplicate. | `life:write` |
| `03-log-ai-activity.sh` | Log an activity with AI involvement and minutes. | `life:write` |
| `04-batch-ingest.sh` | Write several records in one all-or-nothing batch with one batch-level key. | `life:write` |
| `05-context-and-poll.sh` | Read `/api/life/context`, save `snapshotAt`, then poll with `since` to see only what changed. Keeps its cursor in `STATE_FILE`. | `life:read` |
| `06-propose-thread-change.sh` | Read a thread's `version`, then send a change with `propose: true` and `expectedVersion`. Needs `THREAD_ID`. | `life:read`, `life:write` |
| `07-save-weekly-review.sh` | Read the weekly summary and save a short review for that period. | `life:read`, `life:reviews` |
| `ingest.ts` | A self-contained `fetch` client: `outcome`, `activity`, `batch`, `context`, `poll <snapshotAt>`, `propose <threadId>`, `review [date]`. Retries server errors and network failures with the same key and body. | depends on the command |
| `github-release-to-outcome.ts` | Maps `fixtures/github-release.example.json` to an outcome. Dry run by default; `--send` posts it. | `life:write` with `--send` |

Run a script from the repository root, for example:

```bash
./docs/examples/01-report-outcome.sh
THREAD_ID=ck... ./docs/examples/06-propose-thread-change.sh
node docs/examples/ingest.ts context
node docs/examples/github-release-to-outcome.ts            # prints the mapped outcome, sends nothing
```

## Things to know before you run them

- They write real records to the account the token belongs to. Records an agent creates arrive as unconfirmed claims (`proposed` or `reported`) and wait in the person's review queue until they confirm or reject them.
- Each script uses fixed idempotency keys and dedupe keys, so running it again replays or dedupes instead of creating copies. Change the keys if you want a fresh record.
- Records with `sensitive` visibility are returned only to tokens with `life:sensitive`; `private` records are never returned to a token.
- Export and deletion are session-only and cannot be reached with a token.
