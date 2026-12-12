import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The MCP endpoint against a real Postgres database, called the way a connector calls it:
 * JSON-RPC over Streamable HTTP with a bearer token. All people and data are fictional.
 */

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const describeWithDb = hasTestDatabase ? describe.sequential : describe.skip;

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/auth", () => ({
  auth: async () => (sessionState.userId ? { user: { id: sessionState.userId, name: "Ada Example", email: "ada@example.com" } } : null),
}));

type PrismaModule = typeof import("@/lib/prisma");
type ApiTokenModule = typeof import("@/lib/learning/api-token-service");
type Handler = (request: Request) => Promise<Response>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

const EMAIL_PREFIX = "mcp-integration+";
const EMAIL_DOMAIN = "@throughline.integration.test";
const BASE = "http://localhost:3000";

describeWithDb("MCP endpoint", () => {
  let prisma: PrismaModule["prisma"];
  let createApiToken: ApiTokenModule["createApiToken"];
  let revokeApiToken: ApiTokenModule["revokeApiToken"];
  let POST: Handler;
  let GET: Handler;
  let rpcId = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.AUTH_SECRET ??= "integration-test-secret";
    execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
      stdio: "pipe",
    });
    vi.resetModules();
    ({ prisma } = await import("@/lib/prisma"));
    ({ createApiToken, revokeApiToken } = await import("@/lib/learning/api-token-service"));
    ({ POST, GET } = (await import("@/app/api/mcp/route")) as unknown as { POST: Handler; GET: Handler });
  }, 120_000);

  beforeEach(async () => {
    sessionState.userId = null;
    await cleanup();
  });

  afterAll(async () => {
    if (prisma) {
      await cleanup();
      await prisma.$disconnect();
    }
  });

  async function cleanup() {
    await prisma.user.deleteMany({
      where: { AND: [{ email: { startsWith: EMAIL_PREFIX } }, { email: { endsWith: EMAIL_DOMAIN } }] },
    });
  }

  async function createUser(timeZone = "America/Vancouver") {
    return prisma.user.create({
      data: { email: `${EMAIL_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2)}${EMAIL_DOMAIN}`, name: "Ada Example", timeZone },
    });
  }

  type Scope = Parameters<ApiTokenModule["createApiToken"]>[1]["scopes"][number];
  async function token(userId: string, scopes: Scope[], label = "Muse") {
    return createApiToken(userId, { label, scopes });
  }

  async function rpc(bearer: string | null, method: string, params: Record<string, unknown> = {}, extraHeaders: Record<string, string> = {}) {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...extraHeaders,
    };
    if (bearer) headers.authorization = `Bearer ${bearer}`;
    const response = await POST(
      new Request(`${BASE}/api/mcp`, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }) }),
    );
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: (text ? JSON.parse(text) : null) as Json };
  }

  async function callTool(bearer: string, name: string, args: Record<string, unknown> = {}) {
    const result = await rpc(bearer, "tools/call", { name, arguments: args });
    expect(result.status).toBe(200);
    const content = result.body.result;
    return { isError: Boolean(content.isError), data: JSON.parse(content.content[0].text) as Json };
  }

  it("refuses requests without an API token, including a signed-in browser session", async () => {
    const user = await createUser();
    sessionState.userId = user.id;
    const anonymous = await rpc(null, "tools/list");
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get("www-authenticate")).toMatch(/Bearer/);
    const wrong = await rpc("tl_not_a_real_token", "tools/list");
    expect(wrong.status).toBe(401);
    expect((await GET(new Request(`${BASE}/api/mcp`))).status).toBe(401);
  });

  it("initializes and lists only the tools the token's scopes allow", async () => {
    const user = await createUser();
    const reader = await token(user.id, ["life:read"]);
    const init = await rpc(reader.token, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test-client", version: "0.0.1" },
    });
    expect(init.status).toBe(200);
    expect(init.body.result.serverInfo.name).toBe("throughline");
    expect(init.body.result.instructions).toMatch(/get_context/);

    const readTools = (await rpc(reader.token, "tools/list")).body.result.tools.map((tool: Json) => tool.name);
    expect(readTools).toContain("get_context");
    expect(readTools).not.toContain("report_outcome");
    expect(readTools).not.toContain("save_review");

    const writer = await token(user.id, ["life:write"]);
    const writeTools = (await rpc(writer.token, "tools/list")).body.result.tools;
    const names = writeTools.map((tool: Json) => tool.name);
    expect(names).toEqual(expect.arrayContaining(["get_context", "report_outcome", "update_thread", "ingest_batch"]));
    expect(names).not.toContain("save_review");
    const report = writeTools.find((tool: Json) => tool.name === "report_outcome");
    expect(report.inputSchema.type).toBe("object");
    expect(report.inputSchema.required).toEqual(expect.arrayContaining(["title", "occurredAt"]));
    expect(report.annotations.readOnlyHint).toBe(false);

    const reviewer = await token(user.id, ["life:read", "life:reviews"]);
    expect((await rpc(reviewer.token, "tools/list")).body.result.tools.map((tool: Json) => tool.name)).toContain("save_review");
  });

  it("refuses a tool the token cannot use, even when called by name", async () => {
    const user = await createUser();
    const reader = await token(user.id, ["life:read"]);
    const result = await callTool(reader.token, "report_outcome", { title: "Shipped", occurredAt: "2026-12-01" });
    expect(result.isError).toBe(true);
    expect(await prisma.lifeOutcome.count({ where: { userId: user.id } })).toBe(0);
  });

  it("reports outcomes as unconfirmed, deduplicates retries and keeps private records hidden", async () => {
    const user = await createUser();
    const muse = await token(user.id, ["life:write"]);

    const first = await callTool(muse.token, "report_outcome", {
      title: "Published the field guide",
      occurredAt: "2026-12-01",
      dedupeKey: "example:guide:v1",
      idempotencyKey: "muse:guide:1",
    });
    expect(first.isError).toBe(false);
    expect(first.data.outcome.status).toBe("reported");
    expect(first.data.outcome.contribution).toBe("unknown");

    const retry = await callTool(muse.token, "report_outcome", {
      title: "Published the field guide",
      occurredAt: "2026-12-01",
      dedupeKey: "example:guide:v1",
      idempotencyKey: "muse:guide:1",
    });
    expect(retry.data.outcome.id).toBe(first.data.outcome.id);
    expect(await prisma.lifeOutcome.count({ where: { userId: user.id } })).toBe(1);

    // An agent cannot verify its own claim: asking for verified still stores reported.
    const verified = await callTool(muse.token, "report_outcome", { title: "Self-verified", occurredAt: "2026-12-02", status: "verified" });
    expect(verified.data.outcome.status).toBe("reported");
    expect(verified.data.outcome.confirmedAt).toBeNull();

    await prisma.lifeOutcome.create({
      data: { userId: user.id, title: "Private note", occurredAt: new Date("2026-12-03T20:00:00Z"), status: "confirmed", visibility: "private" },
    });
    const listed = await callTool(muse.token, "list_outcomes", { from: "2026-12", to: "2026-12" });
    expect(listed.data.items.map((item: Json) => item.title).sort()).toEqual(["Published the field guide", "Self-verified"]);

    const context = await callTool(muse.token, "get_context", { windowDays: 30 });
    expect(context.isError).toBe(false);
    expect(JSON.stringify(context.data)).not.toContain("Private note");
  });

  it("turns important thread edits into proposals and reports validation errors as tool errors", async () => {
    const user = await createUser();
    const muse = await token(user.id, ["life:write"]);
    const created = await callTool(muse.token, "create_thread", { title: "Garden journal" });
    expect(created.data.thread.confirmation).toBe("proposed");

    // A thread the person keeps: an agent's title change waits for them.
    const own = await prisma.lifeThread.create({ data: { userId: user.id, title: "Orchard notes", confirmation: "confirmed" } });
    const proposal = await callTool(muse.token, "update_thread", { id: own.id, title: "Orchard and garden notes" });
    expect(proposal.isError).toBe(false);
    expect(proposal.data.applied).toBe(false);
    expect(proposal.data.proposal.status).toBe("pending");
    expect((await prisma.lifeThread.findUniqueOrThrow({ where: { id: own.id } })).title).toBe("Orchard notes");
    const pending = await callTool(muse.token, "list_proposals", {});
    expect(pending.data.items.map((item: Json) => item.id)).toContain(proposal.data.proposal.id);

    const missing = await callTool(muse.token, "update_thread", { title: "No id" });
    expect(missing.isError).toBe(true);
    const invalid = await callTool(muse.token, "report_outcome", { title: "" });
    expect(invalid.isError).toBe(true);
    expect(invalid.data.error.code).toBe("VALIDATION_ERROR");
  });

  it("stops working as soon as the token is revoked", async () => {
    const user = await createUser();
    const muse = await token(user.id, ["life:read"]);
    expect((await rpc(muse.token, "tools/list")).status).toBe(200);
    await revokeApiToken(user.id, muse.apiToken.id);
    expect((await rpc(muse.token, "tools/list")).status).toBe(401);
  });
});
