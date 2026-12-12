/**
 * ILLUSTRATIVE ONLY. Throughline ships no GitHub integration and stores no GitHub
 * credentials. This shows how an integration that the person runs themselves, as an agent
 * with its own Throughline token, could map a code-hosting "release published" event onto
 * a Throughline outcome. It reads a fictional payload from a local file.
 *
 *   node docs/examples/github-release-to-outcome.ts                      # dry run: prints the request
 *   THROUGHLINE_TOKEN=tl_... node docs/examples/github-release-to-outcome.ts --send
 *   node docs/examples/github-release-to-outcome.ts path/to/payload.json [--send]
 */
import { readFileSync } from "node:fs";

type ReleaseEvent = {
  action: string;
  repository: { full_name: string; html_url: string };
  release: {
    id: number;
    tag_name: string;
    name: string | null;
    html_url: string;
    published_at: string | null;
    draft: boolean;
    prerelease: boolean;
    body: string | null;
  };
};

type OutcomeRequest = {
  idempotencyKey: string;
  body: Record<string, unknown>;
};

/**
 * The mapping contract:
 * - Only meaningful events become outcomes: a published, non-draft release.
 * - dedupeKey comes from the source's stable identity (repo + tag), so a re-sync, a webhook
 *   retry or a second agent watching the same repository converges on one outcome.
 * - The outcome is a report. Throughline stores it as "reported" until the person confirms.
 * - The release page is evidence; nothing secret is copied, and the release notes are
 *   summarised rather than ingested wholesale.
 */
export function mapReleaseToOutcome(event: ReleaseEvent): OutcomeRequest | null {
  const { repository, release } = event;
  if (event.action !== "published" || release.draft || !release.published_at) return null;

  const dedupeKey = `github:${repository.full_name}:release:${release.tag_name}`;
  const notes = release.body?.trim() ?? "";
  return {
    idempotencyKey: `outcome:${dedupeKey}`,
    body: {
      title: `Released ${release.name?.trim() || release.tag_name} of ${repository.full_name}`,
      description: notes ? notes.slice(0, 500) : undefined,
      occurredAt: release.published_at,
      category: "software",
      // The integration cannot know who did the work; the person can correct this when confirming.
      contribution: "collaborative",
      impactKind: "project_delivered",
      impactValue: 1,
      impactUnit: release.prerelease ? "pre-release" : "release",
      dedupeKey,
      sourceLabel: "Example release mapper",
      evidence: [{ kind: "github_release", title: release.tag_name, url: release.html_url }],
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const send = args.includes("--send");
  const file = args.find((arg) => !arg.startsWith("--")) ?? new URL("./fixtures/github-release.example.json", import.meta.url);
  const event = JSON.parse(readFileSync(file, "utf8")) as ReleaseEvent;

  const request = mapReleaseToOutcome(event);
  if (!request) {
    console.log("Not a published release: nothing to report.");
    return;
  }
  console.log(`Idempotency-Key: ${request.idempotencyKey}`);
  console.log(JSON.stringify(request.body, null, 2));
  if (!send) {
    console.log("\nDry run. Pass --send with THROUGHLINE_TOKEN set to post it.");
    return;
  }

  const token = process.env.THROUGHLINE_TOKEN;
  if (!token) throw new Error("Set THROUGHLINE_TOKEN");
  const base = process.env.THROUGHLINE_URL ?? "http://localhost:3000";
  const response = await fetch(`${base}/api/life/outcomes`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "Idempotency-Key": request.idempotencyKey,
    },
    body: JSON.stringify(request.body),
  });
  const result = (await response.json()) as { created?: boolean; deduplicated?: boolean; outcome?: { id: string; status: string } };
  // 201: new "reported" outcome. 200 + deduplicated: already known, corroboration added.
  console.log(`HTTP ${response.status}`, result.outcome ? { id: result.outcome.id, status: result.outcome.status } : result);
  if (result.deduplicated) console.log("Already reported (by this or another agent); added a corroboration.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
