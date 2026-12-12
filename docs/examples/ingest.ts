/**
 * Throughline Agent API ingestion examples, using only fetch.
 *
 * Fictional data only. Nothing here talks to any service but your Throughline instance.
 *
 *   export THROUGHLINE_TOKEN=tl_...                # a token the person created for you
 *   export THROUGHLINE_URL=http://localhost:3000   # optional
 *   node docs/examples/ingest.ts outcome            # Node 22.18+ (older 22.x: add --experimental-strip-types)
 *
 * Commands: outcome | activity | batch | context | poll <snapshotAt> | propose <threadId> | review [YYYY-MM-DD]
 */

const BASE_URL = process.env.THROUGHLINE_URL ?? "http://localhost:3000";
const TOKEN = process.env.THROUGHLINE_TOKEN;

type ApiResult = { status: number; body: unknown };

/**
 * Sends one request. Network errors and 5xx responses are retried with the SAME body and
 * the SAME Idempotency-Key, which is what makes the retry safe. 4xx responses are returned
 * as they are: retrying them unchanged will not help.
 */
async function api(
  method: string,
  path: string,
  options: { body?: unknown; idempotencyKey?: string; ifMatch?: number } = {},
): Promise<ApiResult> {
  if (!TOKEN) throw new Error("Set THROUGHLINE_TOKEN");
  const headers: Record<string, string> = { Authorization: `Bearer ${TOKEN}` };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  if (options.ifMatch !== undefined) headers["If-Match"] = `"${options.ifMatch}"`;
  const payload = options.body === undefined ? undefined : JSON.stringify(options.body);

  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(`${BASE_URL}${path}`, { method, headers, body: payload });
      const text = await response.text();
      const body: unknown = text ? JSON.parse(text) : null;
      if (response.status >= 500 && attempt < 4) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      return { status: response.status, body };
    } catch (error) {
      if (attempt >= 4) throw error;
      await sleep(500 * 2 ** attempt);
    }
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function show(label: string, result: ApiResult) {
  console.log(`${label}: HTTP ${result.status}`);
  console.log(JSON.stringify(result.body, null, 2));
}

/* ------------------------------------------------------------------ commands */

/** Report an outcome with evidence. dedupeKey = the fact; Idempotency-Key = this request. */
async function reportOutcome() {
  const dedupeKey = "github:acme/example-repo:release:v1.2.0";
  const result = await api("POST", "/api/life/outcomes", {
    idempotencyKey: `outcome:${dedupeKey}`,
    body: {
      title: "Released v1.2.0 of the tide-pool sketchbook app",
      occurredAt: "2026-12-10T20:00:00Z",
      category: "software",
      contribution: "ai_assisted",
      // An estimate of something that has not happened yet: both flags set.
      impactKind: "recurring_time_saved",
      impactValue: 3,
      impactUnit: "hours/month",
      impactIsEstimate: true,
      impactIsProjected: true,
      dedupeKey,
      sourceLabel: "Example release watcher",
      evidence: [
        {
          kind: "github_release",
          title: "v1.2.0",
          url: "https://github.example.test/acme/example-repo/releases/tag/v1.2.0",
        },
      ],
    },
  });
  // 201 created (status "reported"), or 200 with deduplicated: true on a repeat report.
  show("outcome", result);
}

/** Log AI-assisted effort. Leave unknown measures out; never send 0 for "unknown". */
async function logActivity() {
  const result = await api("POST", "/api/life/activities", {
    idempotencyKey: "example-orchestrator:run:run-0042",
    body: {
      summary: "Two coding agents refactored the sync queue while Ada Example reviewed",
      occurredAt: "2026-12-11T19:00:00-08:00",
      humanMinutes: 40,
      humanMinutesEstimate: true,
      aiRuntimeMinutes: 18,
      agentCount: 2,
      // tokenCount unknown here, so it is omitted.
      humanInvolvement: "substantial",
      aiInvolvement: "substantial",
      classification: "production",
      dedupeKey: "example-orchestrator:run:run-0042",
    },
  });
  show("activity", result);
}

/** All-or-nothing batch with one idempotency key for the whole sync window. */
async function batchIngest() {
  const result = await api("POST", "/api/life/batch", {
    body: {
      idempotencyKey: "example-sync:2026-12-11",
      sourceLabel: "Example sync",
      items: [
        {
          type: "activity",
          data: {
            summary: "Evening session on offline sync",
            occurredAt: "2026-12-11T19:00:00-08:00",
            humanMinutes: 50,
            classification: "production",
            dedupeKey: "example-sync:session:2026-12-11-a",
          },
        },
        {
          type: "outcome",
          data: {
            title: "Offline sync works on Android",
            occurredAt: "2026-12-11T21:30:00-08:00",
            category: "software",
            dedupeKey: "github:acme/example-repo:pr:42",
          },
        },
        {
          type: "reflection",
          data: {
            body: "Most progress this week came in short evening sessions.",
            kind: "observation",
            externalId: "example-sync:reflection:2026-W50",
          },
        },
      ],
    },
  });
  show("batch", result);
}

type ContextResponse = {
  snapshotAt: string;
  currentFacts: { threads: { id: string; title: string; status: string; version: number }[] };
  unconfirmedClaims: { outcomes: { id: string; title: string }[] };
  changesSince: null | {
    hasMore: boolean;
    items: { entityType: string; entityId: string; action: string; fields: string[]; createdAt: string }[];
  };
};

/** Read context at the start of a session and print the snapshot to keep. */
async function readContext() {
  const result = await api("GET", "/api/life/context?windowDays=30&limit=20");
  if (result.status !== 200) return show("context", result);
  const context = result.body as ContextResponse;
  console.log("current threads:", context.currentFacts.threads.map((thread) => `${thread.title} (${thread.status})`));
  console.log("awaiting the person:", context.unconfirmedClaims.outcomes.map((outcome) => outcome.title));
  console.log(`next run: node docs/examples/ingest.ts poll ${context.snapshotAt}`);
}

/** Poll for changes since a stored snapshotAt. Returns the value to store for next time. */
async function poll(since: string) {
  const result = await api("GET", `/api/life/context?since=${encodeURIComponent(since)}&limit=20`);
  if (result.status !== 200) return show("poll", result);
  const context = result.body as ContextResponse;
  const changes = context.changesSince;
  for (const change of changes?.items ?? []) {
    console.log(`${change.createdAt} ${change.entityType}:${change.entityId} ${change.action} [${change.fields.join(", ")}]`);
  }
  // With more changes waiting, continue from the last item rather than from snapshotAt.
  const next = changes?.hasMore ? changes.items[changes.items.length - 1].createdAt : context.snapshotAt;
  console.log(`store for next poll: ${next}`);
}

/** Propose a status change instead of overwriting it. */
async function proposeThreadChange(threadId: string) {
  const current = await api("GET", `/api/life/threads/${threadId}`);
  if (current.status !== 200) return show("thread", current);
  const { thread } = current.body as { thread: { version: number } };
  const result = await api("PATCH", `/api/life/threads/${threadId}`, {
    ifMatch: thread.version,
    body: {
      status: "paused",
      propose: true,
      reason: "Ada Example said on 2026-12-10 they want to rest this until spring",
    },
  });
  // 202 with applied: false and the proposal; 409 if the thread changed since it was read.
  show("proposal", result);
}

/** Save a weekly review over the exact period bounds the summary reports. */
async function saveWeeklyReview(day: string) {
  const summaryResult = await api("GET", `/api/life/summaries/weekly?date=${day}`);
  if (summaryResult.status !== 200) return show("summary", summaryResult);
  const summary = summaryResult.body as { start: string; end: string; quiet: boolean; outcomes: { accomplished: unknown[] } };
  const body = summary.quiet
    ? "A quiet week. Nothing needs catching up."
    : `This week held ${summary.outcomes.accomplished.length} confirmed outcome(s).`;
  const result = await api("POST", "/api/life/reviews", {
    idempotencyKey: `example-weekly-review:${summary.start}`,
    body: { period: "weekly", periodStart: summary.start, periodEnd: summary.end, title: "Week in review", body },
  });
  show("review", result);
}

/* ---------------------------------------------------------------------- main */

async function main() {
  const [command, arg] = process.argv.slice(2);
  switch (command) {
    case "outcome":
      return reportOutcome();
    case "activity":
      return logActivity();
    case "batch":
      return batchIngest();
    case "context":
      return readContext();
    case "poll":
      if (!arg) throw new Error("usage: poll <snapshotAt>");
      return poll(arg);
    case "propose":
      if (!arg) throw new Error("usage: propose <threadId>");
      return proposeThreadChange(arg);
    case "review":
      return saveWeeklyReview(arg ?? "2026-12-07");
    default:
      console.log("commands: outcome | activity | batch | context | poll <snapshotAt> | propose <threadId> | review [YYYY-MM-DD]");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

export {};
