import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * End-to-end tests of the Life API against a real Postgres database. Route handlers are
 * called directly with Request objects: bearer tokens are real tokens created in the
 * database, and browser sessions are simulated by mocking Auth.js's auth().
 *
 * All people and data here are fictional.
 */

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const describeWithDb = hasTestDatabase ? describe.sequential : describe.skip;

const sessionState = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("@/lib/auth", () => ({
  auth: async () =>
    sessionState.userId ? { user: { id: sessionState.userId, name: "Ada Example", email: "ada@example.com" } } : null,
}));

type PrismaModule = typeof import("@/lib/prisma");
type ApiTokenModule = typeof import("@/lib/learning/api-token-service");
type CurriculumImportModule = typeof import("@/lib/learning/curriculum-import-service");
type RouteHandler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
type RouteModule = Partial<Record<"GET" | "POST" | "PATCH" | "DELETE", RouteHandler>>;
type Auth = { token: string } | { session: string } | null;
// Response bodies are checked field by field; a loose type keeps the assertions readable.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

const EMAIL_PREFIX = "life-integration+";
const EMAIL_DOMAIN = "@throughline.integration.test";

describeWithDb("Life API integration", () => {
  let prisma: PrismaModule["prisma"];
  let createApiToken: ApiTokenModule["createApiToken"];
  let revokeApiToken: ApiTokenModule["revokeApiToken"];
  let importCurriculum: CurriculumImportModule["importCurriculum"];
  const routes: Record<string, RouteModule> = {};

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
    ({ importCurriculum } = await import("@/lib/learning/curriculum-import-service"));

    const modules: Record<string, Promise<RouteModule>> = {
      threads: import("@/app/api/life/threads/route"),
      thread: import("@/app/api/life/threads/[id]/route"),
      threadGoals: import("@/app/api/life/threads/[id]/goals/route"),
      goal: import("@/app/api/life/goals/[id]/route"),
      goalObservations: import("@/app/api/life/goals/[id]/observations/route"),
      goalEvidence: import("@/app/api/life/goals/[id]/evidence/route"),
      outcomes: import("@/app/api/life/outcomes/route"),
      outcome: import("@/app/api/life/outcomes/[id]/route"),
      outcomeEvidence: import("@/app/api/life/outcomes/[id]/evidence/route"),
      evidence: import("@/app/api/life/evidence/[id]/route"),
      activities: import("@/app/api/life/activities/route"),
      activity: import("@/app/api/life/activities/[id]/route"),
      events: import("@/app/api/life/events/route"),
      event: import("@/app/api/life/events/[id]/route"),
      reflections: import("@/app/api/life/reflections/route"),
      reflection: import("@/app/api/life/reflections/[id]/route"),
      reviews: import("@/app/api/life/reviews/route"),
      review: import("@/app/api/life/reviews/[id]/route"),
      domains: import("@/app/api/life/domains/route"),
      domain: import("@/app/api/life/domains/[id]/route"),
      domainsReorder: import("@/app/api/life/domains/reorder/route"),
      domainsSeed: import("@/app/api/life/domains/seed/route"),
      pending: import("@/app/api/life/pending/route"),
      resolve: import("@/app/api/life/pending/resolve/route"),
      proposals: import("@/app/api/life/proposals/route"),
      settings: import("@/app/api/life/settings/route"),
      summaries: import("@/app/api/life/summaries/[period]/route"),
      timeline: import("@/app/api/life/timeline/route"),
      context: import("@/app/api/life/context/route"),
      aiUsage: import("@/app/api/life/ai-usage/route"),
      batch: import("@/app/api/life/batch/route"),
      exportData: import("@/app/api/life/export/route"),
      data: import("@/app/api/life/data/route"),
      agentContext: import("@/app/api/agent/context/route"),
      agentImport: import("@/app/api/agent/curriculums/import/route"),
    };
    for (const [name, promise] of Object.entries(modules)) routes[name] = await promise;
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

  async function createTestUser(label: string, timeZone = "UTC") {
    return prisma.user.create({
      data: {
        email: `${EMAIL_PREFIX}${label}-${Date.now()}-${Math.random().toString(36).slice(2)}${EMAIL_DOMAIN}`,
        name: label === "grace" ? "Grace Sample" : "Ada Example",
        timeZone,
      },
    });
  }

  type Scope = Parameters<ApiTokenModule["createApiToken"]>[1]["scopes"][number];

  async function tokenFor(userId: string, scopes: Scope[], label = "Hermes") {
    const { token, apiToken } = await createApiToken(userId, { label, scopes });
    return { auth: { token } as Auth, id: apiToken.id };
  }

  /* ------------------------------------------------------------- requests */

  async function call(
    route: string,
    method: "GET" | "POST" | "PATCH" | "DELETE",
    auth: Auth,
    options: { url?: string; body?: unknown; rawBody?: string; headers?: Record<string, string>; params?: Record<string, string> } = {},
  ): Promise<{ status: number; body: Json; text: string; headers: Headers }> {
    const handler = routes[route]?.[method];
    if (!handler) throw new Error(`No ${method} handler for ${route}`);
    const headers = new Headers(options.headers);
    if (auth && "token" in auth) headers.set("authorization", `Bearer ${auth.token}`);
    // A browser marks its own requests; the session rules refuse a write that carries neither header.
    if (auth && "session" in auth && !headers.has("origin") && !headers.has("sec-fetch-site")) {
      headers.set("sec-fetch-site", "same-origin");
    }
    sessionState.userId = auth && "session" in auth ? auth.session : null;
    const body = options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
    if (body !== undefined) headers.set("content-type", "application/json");
    const request = new Request(`http://localhost${options.url ?? "/api/life"}`, { method, headers, body });
    const response = await handler(request, { params: Promise.resolve(options.params ?? {}) });
    const text = await response.text();
    let json: Json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, body: json, text, headers: response.headers };
  }

  const get = (route: string, auth: Auth, url?: string, params?: Record<string, string>, headers?: Record<string, string>) =>
    call(route, "GET", auth, { url, params, headers });
  const post = (route: string, auth: Auth, body: unknown, extra: { params?: Record<string, string>; headers?: Record<string, string>; url?: string } = {}) =>
    call(route, "POST", auth, { body, ...extra });
  const patch = (route: string, auth: Auth, id: string, body: unknown, headers?: Record<string, string>) =>
    call(route, "PATCH", auth, { body, params: { id }, headers });
  const del = (route: string, auth: Auth, id: string) => call(route, "DELETE", auth, { params: { id } });

  const session = (userId: string): Auth => ({ session: userId });
  const outcomeBody = (overrides: Record<string, unknown> = {}) => ({
    title: "Trail run in the hills",
    occurredAt: "2026-05-11T09:00:00.000Z",
    category: "experience",
    ...overrides,
  });

  async function createOutcomeAs(auth: Auth, overrides: Record<string, unknown> = {}) {
    const response = await post("outcomes", auth, outcomeBody(overrides));
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body.outcome as Json;
  }

  async function createThreadAs(auth: Auth, body: Record<string, unknown> = {}) {
    const response = await post("threads", auth, { title: "Learn to swim", ...body });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body.thread as Json;
  }

  // The person, as a signed-in session resolves them, for calling library functions directly.
  const personActor = (userId: string): import("@/lib/life/actor").LifeActor => ({
    userId,
    actorType: "user",
    label: null,
    tokenId: null,
    canReadSensitive: true,
    canWriteReviews: true,
    canReadLearning: true,
  });

  function expectError(response: { status: number; body: Json }, status: number, code: string) {
    expect(response.status, JSON.stringify(response.body)).toBe(status);
    expect(response.body).toEqual({ error: expect.objectContaining({ code, message: expect.any(String) }) });
  }

  /* ---------------------------------------------------------- auth/scopes */

  describe("authentication and scopes", () => {
    it("requires a session or a token and reports 401 in the error envelope", async () => {
      expectError(await get("threads", null), 401, "UNAUTHENTICATED");
      expectError(await get("threads", { token: "tl_not_a_real_token" }), 401, "UNAUTHENTICATED");
    });

    it("enforces life scopes and lets write imply read", async () => {
      const ada = await createTestUser("ada");
      const learningOnly = await tokenFor(ada.id, ["learning:read", "learning:write"]);
      const reader = await tokenFor(ada.id, ["life:read"]);
      const writer = await tokenFor(ada.id, ["life:write"]);

      expectError(await get("threads", learningOnly.auth), 403, "FORBIDDEN");
      expectError(await post("outcomes", learningOnly.auth, outcomeBody()), 403, "FORBIDDEN");
      expect((await get("threads", reader.auth)).status).toBe(200);
      expectError(await post("outcomes", reader.auth, outcomeBody()), 403, "FORBIDDEN");
      expect((await post("outcomes", writer.auth, outcomeBody())).status).toBe(201);
      expect((await get("outcomes", writer.auth)).status).toBe(200);
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(1);
    });

    it("needs life:reviews to save a review, whatever else the token holds", async () => {
      const ada = await createTestUser("ada");
      const writer = await tokenFor(ada.id, ["life:write", "life:sensitive"]);
      const reviewer = await tokenFor(ada.id, ["life:reviews"]);
      const review = { period: "weekly", periodStart: "2026-05-11T00:00:00.000Z", body: "A calm week with one long run." };

      expectError(await post("reviews", writer.auth, review), 403, "FORBIDDEN");
      const saved = await post("reviews", reviewer.auth, review);
      expect(saved.status).toBe(201);
      expect(saved.body.review).toMatchObject({ authorType: "agent", period: "weekly", periodEnd: "2026-05-18T00:00:00.000Z" });
      // life:reviews does not grant reading.
      expectError(await get("reviews", reviewer.auth), 403, "FORBIDDEN");
    });

    it("rejects a revoked token with 401", async () => {
      const ada = await createTestUser("ada");
      const writer = await tokenFor(ada.id, ["life:write"]);
      expect((await get("threads", writer.auth)).status).toBe(200);
      await revokeApiToken(ada.id, writer.id);
      expectError(await get("threads", writer.auth), 401, "UNAUTHENTICATED");
      expectError(await post("outcomes", writer.auth, outcomeBody()), 401, "UNAUTHENTICATED");
    });

    it("keeps the learning Agent API working with learning scopes only", async () => {
      const ada = await createTestUser("ada");
      const learningWriter = await tokenFor(ada.id, ["learning:write"]);
      const lifeWriter = await tokenFor(ada.id, ["life:write", "life:read", "life:sensitive", "life:reviews"]);

      const imported = await post("agentImport", learningWriter.auth, {
        idempotencyKey: "swim-plan",
        curriculum: { name: "Learn front crawl", status: "active" },
        phases: [{ name: "Breathing", topics: [{ name: "Bilateral breathing" }] }],
      });
      expect(imported.status).toBe(201);
      expect(imported.body.curriculum).toMatchObject({ name: "Learn front crawl" });

      const context = await get("agentContext", learningWriter.auth, "/api/agent/context");
      expect(context.status).toBe(200);
      expect(context.body.activeCurriculums).toEqual([expect.objectContaining({ name: "Learn front crawl" })]);

      expectError(await get("agentContext", lifeWriter.auth, "/api/agent/context"), 403, "FORBIDDEN");
      expectError(
        await post("agentImport", lifeWriter.auth, { curriculum: { name: "Nope" }, phases: [] }),
        403,
        "FORBIDDEN",
      );
    });

    it("lets a thread link to the person's own curriculum but not someone else's", async () => {
      const ada = await createTestUser("ada");
      const grace = await createTestUser("grace");
      const adaCurriculum = await importCurriculum(ada.id, { curriculum: { name: "Learn front crawl" }, phases: [] });
      const graceCurriculum = await importCurriculum(grace.id, { curriculum: { name: "Grace's plan" }, phases: [] });

      const thread = await createThreadAs(session(ada.id), { curriculumId: adaCurriculum.id });
      expect(thread).toMatchObject({ type: "learning", curriculum: { id: adaCurriculum.id, name: "Learn front crawl" } });
      expectError(await post("threads", session(ada.id), { title: "Borrowed", curriculumId: graceCurriculum.id }), 400, "VALIDATION_ERROR");
    });
  });

  /* ------------------------------------------------------------ ownership */

  describe("ownership isolation", () => {
    it("never lets one person read, change or reference another person's records", async () => {
      const ada = await createTestUser("ada");
      const grace = await createTestUser("grace");
      const adaSession = session(ada.id);
      const graceSession = session(grace.id);
      const graceAgent = await tokenFor(grace.id, ["life:write", "life:sensitive", "life:reviews", "learning:read"]);

      const domain = (await post("domains", adaSession, { name: "Health & fitness" })).body.domain;
      const thread = await createThreadAs(adaSession, { title: "Run a half marathon", domainIds: [domain.id] });
      const outcome = await createOutcomeAs(adaSession, { threadIds: [thread.id], domainIds: [domain.id] });
      const activity = (await post("activities", adaSession, { summary: "Hill repeats", occurredAt: "2026-05-12T07:00:00Z", threadIds: [thread.id] }))
        .body.activity;
      const event = (await post("events", adaSession, { title: "Moved to the coast", startDate: "2026-04-01T00:00:00Z" })).body.event;
      const reflection = (await post("reflections", adaSession, { body: "Running clears my head.", threadId: thread.id })).body.reflection;
      const goal = (await post("threadGoals", adaSession, { title: "Finish under two hours" }, { params: { id: thread.id } })).body.goal;
      const review = (await post("reviews", adaSession, { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "Good week." })).body.review;

      for (const auth of [graceAgent.auth, graceSession]) {
        expectError(await get("thread", auth, undefined, { id: thread.id }), 404, "NOT_FOUND");
        expectError(await get("outcome", auth, undefined, { id: outcome.id }), 404, "NOT_FOUND");
        expectError(await get("activity", auth, undefined, { id: activity.id }), 404, "NOT_FOUND");
        expectError(await get("event", auth, undefined, { id: event.id }), 404, "NOT_FOUND");
        expectError(await get("reflection", auth, undefined, { id: reflection.id }), 404, "NOT_FOUND");
        expectError(await get("goal", auth, undefined, { id: goal.id }), 404, "NOT_FOUND");
        expectError(await get("review", auth, undefined, { id: review.id }), 404, "NOT_FOUND");
        expectError(await get("domain", auth, undefined, { id: domain.id }), 404, "NOT_FOUND");
        expectError(await get("threadGoals", auth, undefined, { id: thread.id }), 404, "NOT_FOUND");

        expectError(await patch("outcome", auth, outcome.id, { title: "Hijacked" }), 404, "NOT_FOUND");
        expectError(await patch("thread", auth, thread.id, { currentFocus: "Hijacked" }), 404, "NOT_FOUND");
        expectError(await patch("activity", auth, activity.id, { summary: "Hijacked" }), 404, "NOT_FOUND");
        expectError(await patch("event", auth, event.id, { title: "Hijacked" }), 404, "NOT_FOUND");
        expectError(await patch("goal", auth, goal.id, { currentValue: 3 }), 404, "NOT_FOUND");
        expectError(await del("outcome", auth, outcome.id), 404, "NOT_FOUND");
        expectError(await del("reflection", auth, reflection.id), 404, "NOT_FOUND");
        expectError(await del("review", auth, review.id), 404, "NOT_FOUND");
        expectError(await post("outcomeEvidence", auth, { title: "Proof" }, { params: { id: outcome.id } }), 404, "NOT_FOUND");
        expectError(await post("goalObservations", auth, { value: 1 }, { params: { id: goal.id } }), 404, "NOT_FOUND");
      }
      // Domain changes are session-only, so Grace's own session gets the 404.
      expectError(await patch("domain", graceSession, domain.id, { name: "Mine now" }), 404, "NOT_FOUND");
      expectError(await del("domain", graceSession, domain.id), 404, "NOT_FOUND");
      expectError(await post("domainsReorder", graceSession, { domainIds: [domain.id] }), 400, "VALIDATION_ERROR");
      expectError(
        await post("resolve", graceSession, { entityType: "outcome", id: outcome.id, action: "confirm" }),
        404,
        "NOT_FOUND",
      );

      // Referencing Ada's records from Grace's writes fails with 400 and writes nothing.
      const refs = [
        ["outcomes", outcomeBody({ threadIds: [thread.id] })],
        ["outcomes", outcomeBody({ domainIds: [domain.id] })],
        ["outcomes", outcomeBody({ activityIds: [activity.id] })],
        ["activities", { summary: "Run", occurredAt: "2026-05-12T07:00:00Z", threadIds: [thread.id] }],
        ["activities", { summary: "Run", occurredAt: "2026-05-12T07:00:00Z", outcomeIds: [outcome.id] }],
        ["events", { title: "Race", startDate: "2026-05-12T07:00:00Z", domainIds: [domain.id] }],
        ["events", { title: "Race", startDate: "2026-05-12T07:00:00Z", threadIds: [thread.id] }],
        ["reflections", { body: "Hmm", threadId: thread.id }],
        ["reflections", { body: "Hmm", domainId: domain.id }],
        ["threads", { title: "Copy", domainIds: [domain.id] }],
      ] as const;
      for (const [route, body] of refs) {
        const response = await post(route, graceAgent.auth, body);
        expectError(response, 400, "VALIDATION_ERROR");
        expect(response.body.error.message).toMatch(/not found/i);
      }
      const graceOutcome = await createOutcomeAs(graceAgent.auth, { title: "Grace's own run" });
      expectError(await patch("outcome", graceAgent.auth, graceOutcome.id, { threadIds: [thread.id] }), 400, "VALIDATION_ERROR");
      expectError(await post("threadGoals", graceAgent.auth, { title: "Steal" }, { params: { id: thread.id } }), 404, "NOT_FOUND");
      await expect(prisma.lifeActivity.count({ where: { userId: grace.id } })).resolves.toBe(0);
      await expect(prisma.lifeEvent.count({ where: { userId: grace.id } })).resolves.toBe(0);
      await expect(prisma.lifeReflection.count({ where: { userId: grace.id } })).resolves.toBe(0);
      await expect(prisma.lifeThread.count({ where: { userId: grace.id } })).resolves.toBe(0);
      await expect(prisma.lifeOutcome.count({ where: { userId: grace.id } })).resolves.toBe(1);

      // Nothing of Ada's leaks into Grace's lists, context, summaries, timeline, pending or changes.
      const adaStrings = [thread.id, outcome.id, activity.id, event.id, reflection.id, domain.id, goal.id, review.id, "Run a half marathon", "Moved to the coast", "Running clears my head"];
      const views = [
        await get("threads", graceAgent.auth, "/api/life/threads?includeArchived=true"),
        await get("outcomes", graceAgent.auth, "/api/life/outcomes?status=planned,reported,confirmed,verified,dismissed"),
        await get("activities", graceAgent.auth),
        await get("events", graceAgent.auth),
        await get("reflections", graceAgent.auth),
        await get("reviews", graceAgent.auth),
        await get("domains", graceAgent.auth, "/api/life/domains?includeArchived=true"),
        await get("context", graceAgent.auth, "/api/life/context?since=2000-01-01T00:00:00Z&windowDays=365"),
        await get("summaries", graceAgent.auth, "/api/life/summaries/weekly?date=2026-05-13", { period: "weekly" }),
        await get("summaries", graceAgent.auth, "/api/life/summaries/annual?date=2026-05-13", { period: "annual" }),
        await get("timeline", graceAgent.auth, "/api/life/timeline?includeFuture=true"),
        await get("pending", graceAgent.auth),
        await get("proposals", graceAgent.auth),
        await get("aiUsage", graceAgent.auth, "/api/life/ai-usage?from=2026-01-01T00:00:00Z&to=2027-01-01T00:00:00Z"),
        await get("pending", graceSession),
        await get("threads", graceSession),
        await get("context", graceSession, "/api/life/context?since=2000-01-01T00:00:00Z&windowDays=365"),
      ];
      for (const view of views) {
        expect(view.status, view.text).toBe(200);
        for (const value of adaStrings) expect(view.text).not.toContain(value);
      }
      const graceExport = await get("exportData", graceSession);
      for (const value of adaStrings) expect(graceExport.text).not.toContain(value);
    });
  });

  /* ----------------------------------------------------------- visibility */

  describe("visibility", () => {
    async function seedVisibility(userId: string) {
      const auth = session(userId);
      const titles = { standard: "Weekend hike", sensitive: "Therapy milestone", private: "Diary secret" };
      const ids: Record<string, Record<string, string>> = { outcome: {}, thread: {}, event: {}, reflection: {}, activity: {}, review: {} };
      for (const visibility of ["standard", "sensitive", "private"] as const) {
        const title = titles[visibility];
        const thread = await createThreadAs(auth, { title: `${title} thread`, visibility });
        ids.thread[visibility] = thread.id;
        ids.outcome[visibility] = (await createOutcomeAs(auth, { title: `${title} outcome`, visibility, occurredAt: new Date().toISOString(), threadIds: [thread.id] })).id;
        ids.event[visibility] = (await post("events", auth, { title: `${title} event`, visibility, startDate: new Date(Date.now() - 86_400_000).toISOString() })).body.event.id;
        ids.reflection[visibility] = (await post("reflections", auth, { body: `${title} reflection`, visibility, important: true, threadId: thread.id, kind: "values" })).body.reflection.id;
        ids.activity[visibility] = (await post("activities", auth, { summary: `${title} activity`, visibility, occurredAt: new Date().toISOString(), classification: "production", humanMinutes: 10 })).body.activity.id;
        ids.review[visibility] = (await post("reviews", auth, { period: "weekly", periodStart: new Date(Date.now() - 2 * 86_400_000).toISOString(), body: `${title} review`, visibility })).body.review.id;
      }
      return { ids, titles };
    }

    it("never returns private records to tokens and needs life:sensitive for sensitive ones", async () => {
      const ada = await createTestUser("ada");
      const { ids, titles } = await seedVisibility(ada.id);
      const reader = await tokenFor(ada.id, ["life:read", "learning:read"]);
      const sensitive = await tokenFor(ada.id, ["life:read", "life:sensitive"]);
      const everything = await tokenFor(ada.id, ["life:write", "life:sensitive", "life:reviews", "learning:write"]);

      const single = {
        outcome: "outcome",
        thread: "thread",
        event: "event",
        reflection: "reflection",
        activity: "activity",
        review: "review",
      } as const;
      for (const [kind, route] of Object.entries(single)) {
        expect((await get(route, reader.auth, undefined, { id: ids[kind].standard })).status).toBe(200);
        expectError(await get(route, reader.auth, undefined, { id: ids[kind].sensitive }), 404, "NOT_FOUND");
        expectError(await get(route, reader.auth, undefined, { id: ids[kind].private }), 404, "NOT_FOUND");
        expect((await get(route, sensitive.auth, undefined, { id: ids[kind].sensitive })).status).toBe(200);
        expectError(await get(route, sensitive.auth, undefined, { id: ids[kind].private }), 404, "NOT_FOUND");
        expectError(await get(route, everything.auth, undefined, { id: ids[kind].private }), 404, "NOT_FOUND");
        expect((await get(route, session(ada.id), undefined, { id: ids[kind].private })).status).toBe(200);
      }

      const since = "/api/life/context?since=2000-01-01T00:00:00Z&windowDays=365&limit=100";
      const aggregateViews = (auth: Auth) =>
        Promise.all([
          get("threads", auth),
          get("outcomes", auth),
          get("events", auth),
          get("reflections", auth),
          get("activities", auth),
          get("reviews", auth),
          get("context", auth, since),
          get("summaries", auth, "/api/life/summaries/weekly", { period: "weekly" }),
          get("summaries", auth, "/api/life/summaries/annual", { period: "annual" }),
          get("timeline", auth, "/api/life/timeline?includeFuture=true&limit=100"),
          get("pending", auth),
          get("thread", auth, undefined, { id: ids.thread.standard }),
        ]);

      for (const view of await aggregateViews(reader.auth)) {
        expect(view.status, view.text).toBe(200);
        expect(view.text).not.toContain(titles.private);
        expect(view.text).not.toContain(titles.sensitive);
        for (const kind of Object.keys(ids)) {
          expect(view.text).not.toContain(ids[kind].private);
          expect(view.text).not.toContain(ids[kind].sensitive);
        }
      }
      const readerOutcomes = (await get("outcomes", reader.auth)).body.items.map((item: Json) => item.id);
      expect(readerOutcomes).toEqual([ids.outcome.standard]);

      for (const view of [...(await aggregateViews(sensitive.auth)), ...(await aggregateViews(everything.auth))]) {
        expect(view.status, view.text).toBe(200);
        expect(view.text).not.toContain(titles.private);
        for (const kind of Object.keys(ids)) expect(view.text).not.toContain(ids[kind].private);
      }
      const sensitiveOutcomes = (await get("outcomes", sensitive.auth)).body.items.map((item: Json) => item.id).sort();
      expect(sensitiveOutcomes).toEqual([ids.outcome.standard, ids.outcome.sensitive].sort());

      // The person sees everything.
      const sessionOutcomes = (await get("outcomes", session(ada.id))).body.items.map((item: Json) => item.id).sort();
      expect(sessionOutcomes).toEqual([ids.outcome.standard, ids.outcome.sensitive, ids.outcome.private].sort());
      const sessionThreads = (await get("threads", session(ada.id))).body.items;
      expect(sessionThreads).toHaveLength(3);
      const sessionTimeline = await get("timeline", session(ada.id), "/api/life/timeline?includeFuture=true&limit=100");
      expect(sessionTimeline.text).toContain(titles.private);
    });

    it("does not let agents change visibility", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write", "life:sensitive"]);
      const outcome = await createOutcomeAs(agent.auth);
      const thread = await createThreadAs(agent.auth);
      const event = (await post("events", agent.auth, { title: "Race day", startDate: "2026-05-12T07:00:00Z" })).body.event;
      const reflection = (await post("reflections", agent.auth, { body: "Seems to enjoy hills" })).body.reflection;

      expectError(await patch("outcome", agent.auth, outcome.id, { visibility: "standard" }), 403, "FORBIDDEN");
      expectError(await patch("thread", agent.auth, thread.id, { visibility: "private" }), 403, "FORBIDDEN");
      expectError(await patch("event", agent.auth, event.id, { visibility: "private" }), 403, "FORBIDDEN");
      expectError(await patch("reflection", agent.auth, reflection.id, { visibility: "private" }), 403, "FORBIDDEN");
      expectError(await patch("reflection", agent.auth, reflection.id, { important: true }), 403, "FORBIDDEN");
    });

    it("does not reveal a hidden record through dedupeKey, externalId or possible duplicates", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const privateOutcome = await createOutcomeAs(session(ada.id), {
        title: "Trail run in the hills",
        description: "Private notes about the run",
        visibility: "private",
        dedupeKey: "strava:run:42",
      });
      const privateActivity = (await post("activities", session(ada.id), {
        summary: "Private session",
        occurredAt: "2026-05-11T07:00:00Z",
        visibility: "private",
        dedupeKey: "watch:session:7",
      })).body.activity;
      const sensitiveEvent = (await post("events", session(ada.id), {
        title: "Sensitive appointment",
        startDate: "2026-05-11T07:00:00Z",
        visibility: "sensitive",
        dedupeKey: "calendar:event:9",
      })).body.event;
      await post("threads", session(ada.id), { title: "Private thread", visibility: "private", externalId: "notion:thread:1" });
      await post("reflections", session(ada.id), { body: "Private reflection", visibility: "private", externalId: "journal:1" });

      const checks = [
        await post("outcomes", agent.auth, outcomeBody({ dedupeKey: "strava:run:42", evidence: [{ url: "https://example.com/run/42" }] })),
        await post("activities", agent.auth, { summary: "Session", occurredAt: "2026-05-11T07:00:00Z", dedupeKey: "watch:session:7" }),
        await post("events", agent.auth, { title: "Appointment", startDate: "2026-05-11T07:00:00Z", dedupeKey: "calendar:event:9" }),
        await post("threads", agent.auth, { title: "Thread", externalId: "notion:thread:1" }),
        await post("reflections", agent.auth, { body: "Reflection", externalId: "journal:1" }),
      ];
      for (const response of checks) {
        expectError(response, 409, "CONFLICT");
        expect(response.text).not.toMatch(/Private|Sensitive/);
      }
      const stored = await prisma.lifeOutcome.findUniqueOrThrow({ where: { id: privateOutcome.id }, include: { evidence: true } });
      expect(stored.corroborations).toBe(0);
      expect(stored.evidence).toHaveLength(0);
      expect(privateActivity.id).toBeTruthy();
      expect(sensitiveEvent.id).toBeTruthy();

      // A same-titled report does not point the agent at the private outcome.
      const report = await post("outcomes", agent.auth, outcomeBody({ occurredAt: "2026-05-12T09:00:00Z" }));
      expect(report.status).toBe(201);
      expect(report.body.possibleDuplicates).toEqual([]);
      const fromSession = await post("outcomes", session(ada.id), outcomeBody({ occurredAt: "2026-05-13T09:00:00Z" }));
      expect(fromSession.body.possibleDuplicates.map((item: Json) => item.id).sort()).toEqual(
        [privateOutcome.id, report.body.outcome.id].sort(),
      );
    });
  });

  /* ------------------------------------------------------------ human-only */

  describe("human-only actions", () => {
    it("refuses tokens with every scope for confirmation, settings, export, deletion and domain changes", async () => {
      const ada = await createTestUser("ada");
      const all = await tokenFor(ada.id, ["learning:read", "learning:write", "life:read", "life:write", "life:sensitive", "life:reviews"]);
      const outcome = await createOutcomeAs(all.auth);
      const thread = await createThreadAs(all.auth);
      const domain = (await post("domains", session(ada.id), { name: "Health & fitness" })).body.domain;

      for (const action of ["confirm", "verify", "dismiss"]) {
        expectError(await post("resolve", all.auth, { entityType: "outcome", id: outcome.id, action }), 403, "FORBIDDEN");
      }
      expectError(await post("resolve", all.auth, { entityType: "thread", id: thread.id, action: "confirm" }), 403, "FORBIDDEN");
      expectError(await patch("outcome", all.auth, outcome.id, { status: "confirmed" }), 403, "FORBIDDEN");
      expectError(await patch("outcome", all.auth, outcome.id, { status: "verified" }), 403, "FORBIDDEN");
      expectError(await post("outcomeEvidence", all.auth, { kind: "user_confirmation" }, { params: { id: outcome.id } }), 403, "FORBIDDEN");
      expectError(await call("settings", "PATCH", all.auth, { body: { agentsMayDirectlyUpdate: true } }), 403, "FORBIDDEN");
      expectError(await get("exportData", all.auth), 403, "FORBIDDEN");
      expectError(await call("data", "DELETE", all.auth, { body: { confirm: "delete my life data" } }), 403, "FORBIDDEN");
      expectError(await patch("domain", all.auth, domain.id, { name: "Renamed" }), 403, "FORBIDDEN");
      expectError(await patch("domain", all.auth, domain.id, { archived: true }), 403, "FORBIDDEN");
      expectError(await del("domain", all.auth, domain.id), 403, "FORBIDDEN");
      expectError(await post("domainsReorder", all.auth, { domainIds: [domain.id] }), 403, "FORBIDDEN");
      expectError(await post("domainsSeed", all.auth, {}), 403, "FORBIDDEN");

      // Nothing changed.
      await expect(prisma.lifeOutcome.findUniqueOrThrow({ where: { id: outcome.id } })).resolves.toMatchObject({ status: "reported", confirmedAt: null });
      await expect(prisma.lifeThread.findUniqueOrThrow({ where: { id: thread.id } })).resolves.toMatchObject({ confirmation: "proposed" });
      await expect(prisma.lifeDomain.findUniqueOrThrow({ where: { id: domain.id } })).resolves.toMatchObject({ name: "Health & fitness", archivedAt: null });
      // Reading settings is fine, and the refused PATCH changed nothing.
      expect((await get("settings", all.auth)).body.settings.agentsMayDirectlyUpdate).toBe(false);
      await expect(prisma.lifeSettings.findUniqueOrThrow({ where: { userId: ada.id } })).resolves.toMatchObject({ agentsMayDirectlyUpdate: false });
      // Agents may add a domain, but not rename it.
      const added = await post("domains", all.auth, { name: "Creative projects" });
      expect(added.status).toBe(201);
      expect(added.body.domain.source).toEqual({ type: "agent", label: "Hermes" });
    });

    it("stores agent claims as reported or proposed, and lets only the person confirm them", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"], "Hermes nightly");

      const asked = [
        [undefined, "reported"],
        ["reported", "reported"],
        ["confirmed", "reported"],
        ["verified", "reported"],
        ["dismissed", "reported"],
        ["planned", "planned"],
      ] as const;
      for (const [requested, stored] of asked) {
        const outcome = await createOutcomeAs(agent.auth, { title: `Claim ${requested}`, ...(requested ? { status: requested } : {}) });
        expect(outcome.status).toBe(stored);
        expect(outcome.confirmedAt).toBeNull();
        expect(outcome.source).toEqual({ type: "agent", label: "Hermes nightly" });
      }

      const thread = await createThreadAs(agent.auth, { title: "Learn to sail" });
      expect(thread).toMatchObject({ confirmation: "proposed", source: { type: "agent" } });
      const event = (await post("events", agent.auth, { title: "Sailing course", startDate: "2026-05-12T07:00:00Z" })).body.event;
      expect(event.confirmation).toBe("proposed");
      const reflection = (await post("reflections", agent.auth, { body: "Seems drawn to the sea", important: true })).body.reflection;
      expect(reflection).toMatchObject({ authorType: "agent", important: false });
      const userReflection = (await post("reflections", session(ada.id), { body: "I love the sea" })).body.reflection;
      expect(userReflection.authorType).toBe("user");
      const sessionOutcome = await createOutcomeAs(session(ada.id), { title: "Sailed solo", status: "verified" });
      expect(sessionOutcome.status).toBe("confirmed");
      expect(sessionOutcome.confirmedAt).not.toBeNull();

      const pending = await get("pending", session(ada.id));
      expect(pending.body.counts).toMatchObject({ outcomes: 5, threads: 1, events: 1, interpretations: 1 });

      const reported = (await get("outcomes", session(ada.id), "/api/life/outcomes?status=reported")).body.items[0];
      expectError(await post("resolve", session(ada.id), { entityType: "outcome", id: reported.id, action: "verify" }), 400, "VALIDATION_ERROR");
      const confirmed = await post("resolve", session(ada.id), { entityType: "outcome", id: reported.id, action: "confirm" });
      expect(confirmed.status).toBe(200);
      expect(confirmed.body.outcome).toMatchObject({ status: "confirmed", confirmedAt: expect.any(String) });
      expect((await post("outcomeEvidence", session(ada.id), { url: "https://example.com/log" }, { params: { id: reported.id } })).status).toBe(201);
      const verified = await post("resolve", session(ada.id), { entityType: "outcome", id: reported.id, action: "verify" });
      expect(verified.body.outcome.status).toBe("verified");
      expectError(await post("resolve", session(ada.id), { entityType: "thread", id: thread.id, action: "verify" }), 400, "VALIDATION_ERROR");
      expect((await post("resolve", session(ada.id), { entityType: "thread", id: thread.id, action: "confirm" })).body).toMatchObject({ confirmation: "confirmed" });
      expect((await post("resolve", session(ada.id), { entityType: "event", id: event.id, action: "dismiss" })).body).toMatchObject({ confirmation: "dismissed" });
      expect((await get("events", session(ada.id))).body.items).toEqual([]);
    });
  });

  /* ------------------------------------------------------------ proposals */

  describe("agent edits and proposals", () => {
    it("turns important agent edits into proposals but applies routine fields directly", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const thread = await createThreadAs(session(ada.id), { title: "Learn to swim", motivation: "Safety at the beach" });

      const routine = await patch("thread", agent.auth, thread.id, {
        currentFocus: "Bilateral breathing",
        notes: "Pool on Tuesdays",
        links: [{ label: "Drill video", url: "https://example.com/drills" }],
      });
      expect(routine.status).toBe(200);
      expect(routine.body).toMatchObject({ applied: true, thread: { currentFocus: "Bilateral breathing", version: 2 } });

      const important = await patch("thread", agent.auth, thread.id, { title: "Swim a mile", currentFocus: "Endurance" });
      expect(important.status).toBe(202);
      expect(important.body).toMatchObject({ applied: false, proposal: { status: "pending", entityType: "thread", baseVersion: 2 } });
      expect(important.body.proposal.patch).toEqual({ title: "Swim a mile", currentFocus: "Endurance" });
      await expect(prisma.lifeThread.findUniqueOrThrow({ where: { id: thread.id } })).resolves.toMatchObject({
        title: "Learn to swim",
        currentFocus: "Bilateral breathing",
        version: 2,
      });

      expect((await patch("thread", agent.auth, thread.id, { status: "paused" })).status).toBe(202);
      expect((await patch("thread", agent.auth, thread.id, { currentFocus: "Kick sets", propose: true })).status).toBe(202);

      const accepted = await post("resolve", session(ada.id), { entityType: "proposal", id: important.body.proposal.id, action: "accept" });
      expect(accepted.status).toBe(200);
      expect(accepted.body).toMatchObject({ proposal: { status: "accepted" }, record: { title: "Swim a mile", currentFocus: "Endurance", version: 3 } });

      // The paused proposal was filed against version 2: it is now stale.
      const pausedProposal = await prisma.lifeChangeProposal.findFirstOrThrow({ where: { userId: ada.id, entityId: thread.id, status: "pending" }, orderBy: { createdAt: "asc" } });
      const stale = await post("resolve", session(ada.id), { entityType: "proposal", id: pausedProposal.id, action: "accept" });
      expectError(stale, 409, "CONFLICT");
      await expect(prisma.lifeChangeProposal.findUniqueOrThrow({ where: { id: pausedProposal.id } })).resolves.toMatchObject({ status: "stale" });
      await expect(prisma.lifeThread.findUniqueOrThrow({ where: { id: thread.id } })).resolves.toMatchObject({ status: "active" });
      expect((await get("proposals", session(ada.id), "/api/life/proposals?status=stale")).body.items.map((item: Json) => item.id)).toEqual([pausedProposal.id]);

      const last = await prisma.lifeChangeProposal.findFirstOrThrow({ where: { userId: ada.id, entityId: thread.id, status: "pending" } });
      const rejected = await post("resolve", session(ada.id), { entityType: "proposal", id: last.id, action: "reject" });
      expect(rejected.body.proposal.status).toBe("rejected");
      expectError(await post("resolve", session(ada.id), { entityType: "proposal", id: last.id, action: "accept" }), 404, "NOT_FOUND");
      await expect(prisma.lifeThread.findUniqueOrThrow({ where: { id: thread.id } })).resolves.toMatchObject({ currentFocus: "Endurance" });
    });

    it("lets agents update directly when the person allows it", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const thread = await createThreadAs(session(ada.id));
      const outcome = await createOutcomeAs(session(ada.id));

      const settings = await call("settings", "PATCH", session(ada.id), { body: { agentsMayDirectlyUpdate: true } });
      expect(settings.status).toBe(200);
      expect(settings.body.settings.agentsMayDirectlyUpdate).toBe(true);

      const direct = await patch("thread", agent.auth, thread.id, { title: "Swim a mile" });
      expect(direct.status).toBe(200);
      expect(direct.body.thread.title).toBe("Swim a mile");
      expect((await patch("outcome", agent.auth, outcome.id, { significance: "First open-water swim" })).status).toBe(200);
      // An agent can still ask to propose.
      expect((await patch("thread", agent.auth, thread.id, { title: "Swim two miles", propose: true })).status).toBe(202);
      // And still cannot confirm.
      expectError(await patch("outcome", agent.auth, outcome.id, { status: "verified" }), 403, "FORBIDDEN");
    });

    it("lets an agent revise or delete only its own unconfirmed claims", async () => {
      const ada = await createTestUser("ada");
      const first = await tokenFor(ada.id, ["life:write"], "Hermes");
      const second = await tokenFor(ada.id, ["life:write"], "Muse");

      const claim = await createOutcomeAs(first.auth, { title: "Fixed the bike" });
      const otherAgentEdit = await patch("outcome", second.auth, claim.id, { title: "Replaced the bike" });
      expect(otherAgentEdit.status).toBe(202);
      expectError(await del("outcome", second.auth, claim.id), 403, "FORBIDDEN");
      const ownEdit = await patch("outcome", first.auth, claim.id, { title: "Fixed the bike chain" });
      expect(ownEdit.status).toBe(200);
      expect(ownEdit.body.outcome.title).toBe("Fixed the bike chain");

      const agentThread = await createThreadAs(first.auth, { title: "Bike maintenance" });
      expect((await patch("thread", second.auth, agentThread.id, { title: "Bike repair" })).status).toBe(202);
      expect((await patch("thread", first.auth, agentThread.id, { title: "Bike repair" })).status).toBe(200);
      expectError(await del("thread", second.auth, agentThread.id), 403, "FORBIDDEN");

      const agentEvent = (await post("events", first.auth, { title: "Bike race", startDate: "2026-05-12T07:00:00Z" })).body.event;
      expect((await patch("event", second.auth, agentEvent.id, { title: "Bike rally" })).status).toBe(202);
      expect((await patch("event", first.auth, agentEvent.id, { title: "Bike rally" })).status).toBe(200);
      expectError(await del("event", second.auth, agentEvent.id), 403, "FORBIDDEN");

      // Once the person confirms, the claim is theirs.
      await post("resolve", session(ada.id), { entityType: "outcome", id: claim.id, action: "confirm" });
      expect((await patch("outcome", first.auth, claim.id, { title: "Something else" })).status).toBe(202);
      expectError(await del("outcome", first.auth, claim.id), 403, "FORBIDDEN");

      const withdrawn = await createOutcomeAs(first.auth, { title: "Mistaken report" });
      expect((await del("outcome", first.auth, withdrawn.id)).body).toEqual({ id: withdrawn.id, deleted: true });
      expect((await del("thread", first.auth, agentThread.id)).status).toBe(200);
      expect((await del("event", first.auth, agentEvent.id)).status).toBe(200);

      // The person's own records are never the agent's to delete.
      const human = await createOutcomeAs(session(ada.id), { title: "Ada's own" });
      expectError(await del("outcome", first.auth, human.id), 403, "FORBIDDEN");
      expect((await del("outcome", session(ada.id), human.id)).status).toBe(200);
    });

    it("never lets agents edit the person's reflections, activities or reviews", async () => {
      const ada = await createTestUser("ada");
      const first = await tokenFor(ada.id, ["life:write", "life:reviews"], "Hermes");
      const second = await tokenFor(ada.id, ["life:write", "life:reviews"], "Muse");

      const own = (await post("reflections", session(ada.id), { body: "Swimming makes me calm" })).body.reflection;
      expectError(await patch("reflection", first.auth, own.id, { body: "Swimming makes Ada anxious" }), 403, "FORBIDDEN");
      expectError(await del("reflection", first.auth, own.id), 403, "FORBIDDEN");
      await expect(prisma.lifeReflection.findUniqueOrThrow({ where: { id: own.id } })).resolves.toMatchObject({ body: "Swimming makes me calm" });

      const interpretation = (await post("reflections", first.auth, { body: "Seems to swim more when stressed" })).body.reflection;
      expectError(await patch("reflection", second.auth, interpretation.id, { body: "Changed" }), 403, "FORBIDDEN");
      const revised = await patch("reflection", first.auth, interpretation.id, { body: "Swims more in busy weeks" });
      expect(revised.status).toBe(200);
      expect(revised.body.reflection).toMatchObject({ body: "Swims more in busy weeks", authorType: "agent", version: 2 });

      const activity = (await post("activities", session(ada.id), { summary: "Pool session", occurredAt: "2026-05-12T07:00:00Z" })).body.activity;
      expectError(await patch("activity", first.auth, activity.id, { summary: "Changed" }), 403, "FORBIDDEN");
      expectError(await del("activity", first.auth, activity.id), 403, "FORBIDDEN");
      const agentActivity = (await post("activities", first.auth, { summary: "Agent run", occurredAt: "2026-05-12T07:00:00Z" })).body.activity;
      expectError(await patch("activity", second.auth, agentActivity.id, { summary: "Changed" }), 403, "FORBIDDEN");
      expect((await patch("activity", first.auth, agentActivity.id, { summary: "Agent run, revised" })).status).toBe(200);

      const review = (await post("reviews", session(ada.id), { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "Mine" })).body.review;
      expectError(await patch("review", first.auth, review.id, { body: "Overwritten" }), 403, "FORBIDDEN");
      expectError(await del("review", first.auth, review.id), 403, "FORBIDDEN");
      const agentReview = (await post("reviews", first.auth, { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "Agent's" })).body.review;
      expectError(await patch("review", second.auth, agentReview.id, { body: "Overwritten" }), 403, "FORBIDDEN");
      expect((await patch("review", first.auth, agentReview.id, { body: "Agent's, revised" })).status).toBe(200);
    });

    it("files goal edits as proposals except progress values, and outcome proposals apply on accept", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const thread = await createThreadAs(session(ada.id));
      const goal = (await post("threadGoals", session(ada.id), { title: "Swim 1500 m", targetValue: 1500, unit: "m" }, { params: { id: thread.id } })).body.goal;

      expect((await patch("goal", agent.auth, goal.id, { currentValue: 500 })).body).toMatchObject({ applied: true, goal: { currentValue: 500, progress: 0.333 } });
      const proposal = await patch("goal", agent.auth, goal.id, { title: "Swim 2000 m", targetValue: 2000 });
      expect(proposal.status).toBe(202);
      const accepted = await post("resolve", session(ada.id), { entityType: "proposal", id: proposal.body.proposal.id, action: "accept" });
      expect(accepted.body.record).toMatchObject({ title: "Swim 2000 m", targetValue: 2000, progress: 0.25 });

      const outcome = await createOutcomeAs(session(ada.id));
      const outcomeProposal = await patch("outcome", agent.auth, outcome.id, { significance: "First race" });
      expect(outcomeProposal.status).toBe(202);
      const applied = await post("resolve", session(ada.id), { entityType: "proposal", id: outcomeProposal.body.proposal.id, action: "accept" });
      expect(applied.body.record).toMatchObject({ significance: "First race", status: "confirmed" });
    });

    it("shows each agent only the proposals it filed", async () => {
      const ada = await createTestUser("ada");
      const first = await tokenFor(ada.id, ["life:write", "life:sensitive"], "Hermes");
      const second = await tokenFor(ada.id, ["life:write", "life:sensitive"], "Muse");
      const thread = await createThreadAs(session(ada.id), { title: "Learn to swim" });
      const filed = await patch("thread", first.auth, thread.id, { title: "Swim the channel" });
      expect(filed.status).toBe(202);

      expect((await get("proposals", first.auth)).body.items.map((item: Json) => item.id)).toEqual([filed.body.proposal.id]);
      expect((await get("proposals", second.auth)).body.items).toEqual([]);
      const secondPending = await get("pending", second.auth);
      expect(secondPending.body.proposals).toEqual([]);
      expect(secondPending.text).not.toContain("Swim the channel");
      expect((await get("pending", first.auth)).body.proposals).toHaveLength(1);
      expect((await get("pending", session(ada.id))).body.proposals).toHaveLength(1);
      const secondContext = await get("context", second.auth);
      expect(secondContext.body.unconfirmedClaims.proposals).toEqual([]);
    });
  });

  /* ----------------------------------------------------------- idempotency */

  describe("idempotency and deduplication", () => {
    it("replays the same key and body, and refuses the same key with a different body", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write", "life:reviews"]);

      const first = await post("outcomes", agent.auth, outcomeBody(), { headers: { "Idempotency-Key": "run-2026-05-11" } });
      const second = await post("outcomes", agent.auth, outcomeBody(), { headers: { "Idempotency-Key": "run-2026-05-11" } });
      expect(first.status).toBe(201);
      expect(second.status).toBe(200);
      expect(second.body).toMatchObject({ created: false, replayed: true, outcome: { id: first.body.outcome.id } });
      expectError(await post("outcomes", agent.auth, outcomeBody({ title: "Different" }), { headers: { "Idempotency-Key": "run-2026-05-11" } }), 409, "CONFLICT");

      const bodyKey = outcomeBody({ title: "Swim", idempotencyKey: "swim-1" });
      const a = await post("outcomes", agent.auth, bodyKey);
      const b = await post("outcomes", agent.auth, bodyKey);
      expect([a.status, b.status]).toEqual([201, 200]);
      expect(b.body.outcome.id).toBe(a.body.outcome.id);
      expectError(await post("outcomes", agent.auth, { ...bodyKey, description: "changed" }), 409, "CONFLICT");
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(2);

      const cases: [string, Record<string, unknown>, string][] = [
        ["threads", { title: "Learn to sail" }, "thread"],
        ["activities", { summary: "Sail practice", occurredAt: "2026-05-12T07:00:00Z" }, "activity"],
        ["events", { title: "Regatta", startDate: "2026-05-12T07:00:00Z" }, "event"],
        ["reflections", { body: "Sailing feels freeing" }, "reflection"],
        ["reviews", { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "A sailing week" }, "review"],
      ];
      for (const [route, body, key] of cases) {
        const headers = { "Idempotency-Key": `${route}-key` };
        const one = await post(route, agent.auth, body, { headers });
        const two = await post(route, agent.auth, body, { headers });
        expect(one.status, route).toBe(201);
        expect(two.status, route).toBe(200);
        expect(two.body[key].id).toBe(one.body[key].id);
        expect(two.body.replayed).toBe(true);
        expectError(await post(route, agent.auth, { ...body, visibility: "sensitive" }, { headers }), 409, "CONFLICT");
      }
      await expect(prisma.lifeThread.count({ where: { userId: ada.id } })).resolves.toBe(1);
      await expect(prisma.lifeReview.count({ where: { userId: ada.id } })).resolves.toBe(1);

      const goalThread = (await post("threads", session(ada.id), { title: "Goal thread" })).body.thread;
      const goalOne = await post("threadGoals", agent.auth, { title: "Sail solo" }, { params: { id: goalThread.id }, headers: { "Idempotency-Key": "goal" } });
      const goalTwo = await post("threadGoals", agent.auth, { title: "Sail solo" }, { params: { id: goalThread.id }, headers: { "Idempotency-Key": "goal" } });
      expect([goalOne.status, goalTwo.status]).toEqual([201, 200]);
      expect(goalTwo.body.goal.id).toBe(goalOne.body.goal.id);
    });

    it("keeps idempotency keys per person", async () => {
      const ada = await createTestUser("ada");
      const grace = await createTestUser("grace");
      const adaAgent = await tokenFor(ada.id, ["life:write"]);
      const graceAgent = await tokenFor(grace.id, ["life:write"]);
      const one = await post("outcomes", adaAgent.auth, outcomeBody(), { headers: { "Idempotency-Key": "shared" } });
      const two = await post("outcomes", graceAgent.auth, outcomeBody({ title: "Grace's run" }), { headers: { "Idempotency-Key": "shared" } });
      expect([one.status, two.status]).toEqual([201, 201]);
      expect(two.body.outcome.id).not.toBe(one.body.outcome.id);
    });

    it("corroborates a second report with the same dedupeKey and attaches only new evidence", async () => {
      const ada = await createTestUser("ada");
      const hermes = await tokenFor(ada.id, ["life:write"], "Hermes");
      const muse = await tokenFor(ada.id, ["life:write"], "Muse");

      const first = await post("outcomes", hermes.auth, outcomeBody({ dedupeKey: "strava:42", evidence: [{ url: "https://example.com/run/42" }] }));
      expect(first.status).toBe(201);
      expect(first.body).toMatchObject({ created: true, deduplicated: false });
      const second = await post("outcomes", muse.auth, outcomeBody({
        dedupeKey: "strava:42",
        title: "Hill run",
        evidence: [{ url: "https://example.com/run/42" }, { url: "https://example.com/photo/42", kind: "photo" }],
      }));
      expect(second.status).toBe(200);
      expect(second.body).toMatchObject({ created: false, deduplicated: true, outcome: { id: first.body.outcome.id, title: "Trail run in the hills", corroborations: 1 } });
      expect(second.body.outcome.evidence.map((item: Json) => item.url).sort()).toEqual(["https://example.com/photo/42", "https://example.com/run/42"]);
      const third = await post("outcomes", hermes.auth, outcomeBody({ dedupeKey: "strava:42" }));
      expect(third.body.outcome.corroborations).toBe(2);
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(1);

      const activity = await post("activities", hermes.auth, { summary: "Hill repeats", occurredAt: "2026-05-12T07:00:00Z", dedupeKey: "watch:1" });
      const activityAgain = await post("activities", muse.auth, { summary: "Hills", occurredAt: "2026-05-12T07:00:00Z", dedupeKey: "watch:1" });
      expect([activity.status, activityAgain.status]).toEqual([201, 200]);
      expect(activityAgain.body).toMatchObject({ deduplicated: true, activity: { id: activity.body.activity.id, summary: "Hill repeats" } });

      const event = await post("events", hermes.auth, { title: "Half marathon", startDate: "2026-05-12T07:00:00Z", dedupeKey: "race:1" });
      const eventAgain = await post("events", muse.auth, { title: "Half", startDate: "2026-05-12T07:00:00Z", dedupeKey: "race:1" });
      expect([event.status, eventAgain.status]).toEqual([201, 200]);
      expect(eventAgain.body).toMatchObject({ deduplicated: true, event: { id: event.body.event.id } });
    });

    it("does not count a retried request as a corroboration", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const body = outcomeBody({ dedupeKey: "strava:77" });
      const headers = { "Idempotency-Key": "retry-77" };

      const first = await post("outcomes", agent.auth, body, { headers });
      const retry = await post("outcomes", agent.auth, body, { headers });
      expect([first.status, retry.status]).toEqual([201, 200]);
      expect(retry.body).toMatchObject({ replayed: true, outcome: { id: first.body.outcome.id, corroborations: 0 } });
      expectError(await post("outcomes", agent.auth, { ...body, title: "Changed title" }, { headers }), 409, "CONFLICT");
      await expect(prisma.lifeOutcome.findUniqueOrThrow({ where: { id: first.body.outcome.id } })).resolves.toMatchObject({ corroborations: 0 });

      // A new key with the same dedupeKey is a genuine second report.
      const corroboration = await post("outcomes", agent.auth, body, { headers: { "Idempotency-Key": "second-report" } });
      expect(corroboration.body).toMatchObject({ deduplicated: true, outcome: { corroborations: 1 } });
      const corroborationRetry = await post("outcomes", agent.auth, body, { headers: { "Idempotency-Key": "second-report" } });
      expect(corroborationRetry.body).toMatchObject({ replayed: true, outcome: { corroborations: 1 } });

      const activityBody = { summary: "Swim", occurredAt: "2026-05-12T07:00:00Z", dedupeKey: "pool:1" };
      await post("activities", agent.auth, activityBody, { headers: { "Idempotency-Key": "act" } });
      expectError(await post("activities", agent.auth, { ...activityBody, humanMinutes: 30 }, { headers: { "Idempotency-Key": "act" } }), 409, "CONFLICT");
    });

    it("lists similar-titled outcomes within a week as possible duplicates without merging them", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const original = await createOutcomeAs(session(ada.id));
      const dismissed = await createOutcomeAs(session(ada.id), { occurredAt: "2026-05-10T09:00:00Z", status: "dismissed" });

      const near = await post("outcomes", agent.auth, outcomeBody({ title: "  Trail Run in the Hills! ", occurredAt: "2026-05-17T08:00:00Z" }));
      expect(near.status).toBe(201);
      expect(near.body.possibleDuplicates).toEqual([
        { id: original.id, title: "Trail run in the hills", occurredAt: "2026-05-11T09:00:00.000Z", status: "confirmed" },
      ]);
      expect(near.body.outcome.id).not.toBe(original.id);
      expect(near.text).not.toContain(dismissed.id);

      const far = await post("outcomes", agent.auth, outcomeBody({ occurredAt: "2026-05-30T09:00:00Z" }));
      expect(far.body.possibleDuplicates).toEqual([]);
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(4);
    });

    it("never creates two records from concurrent duplicate posts", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);

      const keyed = await Promise.all(
        Array.from({ length: 6 }, () => post("outcomes", agent.auth, outcomeBody({ title: "Keyed" }), { headers: { "Idempotency-Key": "same-moment" } })),
      );
      expect(keyed.map((response) => response.status).sort()).toEqual([200, 200, 200, 200, 200, 201]);
      expect(new Set(keyed.map((response) => response.body.outcome.id)).size).toBe(1);
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id, title: "Keyed" } })).resolves.toBe(1);

      const deduped = await Promise.all(
        Array.from({ length: 6 }, () => post("outcomes", agent.auth, outcomeBody({ title: "Deduped", dedupeKey: "same-run" }))),
      );
      expect(deduped.every((response) => response.status === 200 || response.status === 201)).toBe(true);
      expect(new Set(deduped.map((response) => response.body.outcome.id)).size).toBe(1);
      await expect(prisma.lifeOutcome.findMany({ where: { userId: ada.id, title: "Deduped" } })).resolves.toEqual([
        expect.objectContaining({ corroborations: 5 }),
      ]);

      const activities = await Promise.all(
        Array.from({ length: 6 }, () => post("activities", agent.auth, { summary: "Same swim", occurredAt: "2026-05-12T07:00:00Z", dedupeKey: "swim:1" })),
      );
      expect(activities.every((response) => response.status === 200 || response.status === 201)).toBe(true);
      await expect(prisma.lifeActivity.count({ where: { userId: ada.id } })).resolves.toBe(1);

      const events = await Promise.all(
        Array.from({ length: 6 }, () => post("events", agent.auth, { title: "Same race", startDate: "2026-05-12T07:00:00Z", dedupeKey: "race:1" })),
      );
      expect(events.every((response) => response.status === 200 || response.status === 201)).toBe(true);
      await expect(prisma.lifeEvent.count({ where: { userId: ada.id } })).resolves.toBe(1);

      const threads = await Promise.all(
        Array.from({ length: 6 }, () => post("threads", agent.auth, { title: "Same thread", externalId: "notion:1" })),
      );
      expect(threads.every((response) => response.status === 200 || response.status === 201)).toBe(true);
      await expect(prisma.lifeThread.count({ where: { userId: ada.id } })).resolves.toBe(1);

      const batches = await Promise.all(
        Array.from({ length: 4 }, () =>
          post("batch", agent.auth, { items: [{ type: "reflection", data: { body: "Same batch" } }] }, { headers: { "Idempotency-Key": "batch-moment" } }),
        ),
      );
      expect(batches.every((response) => response.status === 200)).toBe(true);
      expect(new Set(batches.map((response) => response.body.results[0].id)).size).toBe(1);
      await expect(prisma.lifeReflection.count({ where: { userId: ada.id } })).resolves.toBe(1);
    });
  });

  /* ----------------------------------------------------------- concurrency */

  describe("optimistic concurrency", () => {
    it("checks expectedVersion in the body and If-Match in the header", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const thread = await createThreadAs(auth);
      expect(thread.version).toBe(1);

      const updated = await patch("thread", auth, thread.id, { description: "Weekly lessons", expectedVersion: 1 });
      expect(updated.body.thread.version).toBe(2);
      const conflictResponse = await patch("thread", auth, thread.id, { description: "Stale write", expectedVersion: 1 });
      expectError(conflictResponse, 409, "CONFLICT");
      expect(conflictResponse.body.error.details).toEqual({ expectedVersion: 1, currentVersion: 2 });

      expect((await patch("thread", auth, thread.id, { description: "Header write" }, { "If-Match": '"2"' })).body.thread.version).toBe(3);
      expect((await patch("thread", auth, thread.id, { description: "Weak etag" }, { "If-Match": 'W/"3"' })).body.thread.version).toBe(4);
      expectError(await patch("thread", auth, thread.id, { description: "Stale" }, { "If-Match": "3" }), 409, "CONFLICT");
      expectError(await patch("thread", auth, thread.id, { description: "Bad" }, { "If-Match": "abc" }), 400, "VALIDATION_ERROR");
      // A body version wins over the header.
      expect((await patch("thread", auth, thread.id, { description: "Body wins", expectedVersion: 4 }, { "If-Match": "1" })).status).toBe(200);
      await expect(prisma.lifeThread.findUniqueOrThrow({ where: { id: thread.id } })).resolves.toMatchObject({ description: "Body wins", version: 5 });
    });

    it("applies to every versioned record", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const thread = await createThreadAs(auth);
      const records: [string, string, Record<string, unknown>][] = [
        ["outcome", (await createOutcomeAs(auth)).id, { title: "Renamed" }],
        ["activity", (await post("activities", auth, { summary: "Swim", occurredAt: "2026-05-12T07:00:00Z" })).body.activity.id, { summary: "Renamed" }],
        ["event", (await post("events", auth, { title: "Race", startDate: "2026-05-12T07:00:00Z" })).body.event.id, { title: "Renamed" }],
        ["reflection", (await post("reflections", auth, { body: "Calm" })).body.reflection.id, { body: "Renamed" }],
        ["review", (await post("reviews", auth, { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "Fine" })).body.review.id, { body: "Renamed" }],
        ["goal", (await post("threadGoals", auth, { title: "Swim" }, { params: { id: thread.id } })).body.goal.id, { title: "Renamed" }],
        ["domain", (await post("domains", auth, { name: "Health" })).body.domain.id, { name: "Wellbeing" }],
      ];
      for (const [route, id, body] of records) {
        expectError(await patch(route, auth, id, { ...body, expectedVersion: 7 }), 409, "CONFLICT");
        expectError(await patch(route, auth, id, body, { "If-Match": "7" }), 409, "CONFLICT");
        const ok = await patch(route, auth, id, { ...body, expectedVersion: 1 });
        expect(ok.status, `${route}: ${ok.text}`).toBe(200);
      }
    });
  });

  /* ----------------------------------------------------------------- batch */

  describe("batch ingestion", () => {
    it("writes every item, as agent claims, and replays with the same key", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"], "Hermes");
      const thread = await createThreadAs(session(ada.id));
      const batch = {
        idempotencyKey: "nightly-2026-05-12",
        sourceLabel: "Nightly import",
        items: [
          { type: "outcome", data: outcomeBody({ status: "verified", threadIds: [thread.id], dedupeKey: "strava:1" }) },
          { type: "activity", data: { summary: "Hill repeats", occurredAt: "2026-05-12T07:00:00Z", humanMinutes: 40, threadIds: [thread.id] } },
          { type: "event", data: { title: "Moved to the coast", startDate: "2026-04-01T00:00:00Z" } },
          { type: "reflection", data: { body: "Seems happier outdoors", threadId: thread.id } },
        ],
      };
      const first = await post("batch", agent.auth, batch);
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ replayed: false, counts: { created: 4, deduplicated: 0 } });
      expect(first.body.results.map((result: Json) => [result.index, result.type, result.status])).toEqual([
        [0, "outcome", "created"],
        [1, "activity", "created"],
        [2, "event", "created"],
        [3, "reflection", "created"],
      ]);
      const ids = first.body.results.map((result: Json) => result.id);
      await expect(prisma.lifeOutcome.findUniqueOrThrow({ where: { id: ids[0] } })).resolves.toMatchObject({ status: "reported", sourceLabel: "Nightly import" });
      await expect(prisma.lifeEvent.findUniqueOrThrow({ where: { id: ids[2] } })).resolves.toMatchObject({ confirmation: "proposed" });
      await expect(prisma.lifeReflection.findUniqueOrThrow({ where: { id: ids[3] } })).resolves.toMatchObject({ authorType: "agent" });

      const replay = await post("batch", agent.auth, batch);
      expect(replay.status).toBe(200);
      expect(replay.body.replayed).toBe(true);
      expect(replay.body.results.map((result: Json) => result.id)).toEqual(ids);
      expect(replay.body.results.every((result: Json) => result.status === "replayed")).toBe(true);
      expectError(await post("batch", agent.auth, { ...batch, sourceLabel: "Other" }), 409, "CONFLICT");
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(1);
      await expect(prisma.lifeActivity.count({ where: { userId: ada.id } })).resolves.toBe(1);

      // A new batch reporting the same outcome deduplicates it.
      const again = await post("batch", agent.auth, { items: [{ type: "outcome", data: outcomeBody({ dedupeKey: "strava:1" }) }] }, { headers: { "Idempotency-Key": "header-key" } });
      expect(again.body.results[0]).toMatchObject({ id: ids[0], status: "deduplicated" });
      expect(again.body.counts).toEqual({ created: 0, deduplicated: 1 });
      expect((await post("batch", agent.auth, { items: [{ type: "outcome", data: outcomeBody({ dedupeKey: "strava:1" }) }] }, { headers: { "Idempotency-Key": "header-key" } })).body.replayed).toBe(true);
    });

    it("rolls the whole batch back when one item fails, naming the item", async () => {
      const ada = await createTestUser("ada");
      const grace = await createTestUser("grace");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const graceThread = await createThreadAs(session(grace.id), { title: "Grace's thread" });

      const response = await post("batch", agent.auth, {
        idempotencyKey: "will-fail",
        items: [
          { type: "outcome", data: outcomeBody() },
          { type: "activity", data: { summary: "Run", occurredAt: "2026-05-12T07:00:00Z" } },
          { type: "reflection", data: { body: "Borrowed", threadId: graceThread.id } },
          { type: "event", data: { title: "Race", startDate: "2026-05-12T07:00:00Z" } },
        ],
      });
      expectError(response, 400, "VALIDATION_ERROR");
      expect(response.body.error.message).toMatch(/^Item 2:/);
      expect(response.body.error.details).toMatchObject({ index: 2 });
      for (const count of [
        prisma.lifeOutcome.count({ where: { userId: ada.id } }),
        prisma.lifeActivity.count({ where: { userId: ada.id } }),
        prisma.lifeEvent.count({ where: { userId: ada.id } }),
        prisma.lifeReflection.count({ where: { userId: ada.id } }),
        prisma.lifeChange.count({ where: { userId: ada.id } }),
        prisma.agentRequest.count({ where: { userId: ada.id } }),
      ]) {
        await expect(count).resolves.toBe(0);
      }

      const endBeforeStart = await post("batch", agent.auth, {
        items: [
          { type: "reflection", data: { body: "Fine" } },
          { type: "event", data: { title: "Backwards", startDate: "2026-05-12T07:00:00Z", endDate: "2026-05-01T07:00:00Z" } },
        ],
      });
      expectError(endBeforeStart, 400, "VALIDATION_ERROR");
      expect(endBeforeStart.body.error.details).toMatchObject({ index: 1 });

      const invalid = await post("batch", agent.auth, {
        items: [
          { type: "reflection", data: { body: "Fine" } },
          { type: "outcome", data: { title: "No date" } },
        ],
      });
      expectError(invalid, 400, "VALIDATION_ERROR");
      expect(invalid.body.error.details.properties.items.items[0]).toBeNull();
      expect(invalid.body.error.details.properties.items.items[1]).toBeTruthy();
      await expect(prisma.lifeReflection.count({ where: { userId: ada.id } })).resolves.toBe(0);

      // The failed key was not consumed: a corrected batch with it succeeds.
      const retried = await post("batch", agent.auth, { idempotencyKey: "will-fail", items: [{ type: "outcome", data: outcomeBody() }] });
      expect(retried.status).toBe(200);
      expect(retried.body.counts.created).toBe(1);
    });

    it("refuses duplicate dedupeKeys or externalIds within one batch", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const duplicated = await post("batch", agent.auth, {
        items: [
          { type: "outcome", data: outcomeBody({ dedupeKey: "same" }) },
          { type: "activity", data: { summary: "Same key, other type", occurredAt: "2026-05-12T07:00:00Z", dedupeKey: "same" } },
          { type: "outcome", data: outcomeBody({ dedupeKey: "same", title: "Again" }) },
        ],
      });
      expectError(duplicated, 409, "CONFLICT");
      expect(duplicated.body.error.details).toEqual({ index: 2 });
      expectError(
        await post("batch", agent.auth, {
          items: [
            { type: "reflection", data: { body: "a", externalId: "journal:1" } },
            { type: "reflection", data: { body: "b", externalId: "journal:1" } },
          ],
        }),
        409,
        "CONFLICT",
      );
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(0);
      await expect(prisma.lifeActivity.count({ where: { userId: ada.id } })).resolves.toBe(0);
    });

    it("accepts batches up to 1 MB and refuses larger ones", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const items = Array.from({ length: 20 }, (_, index) => ({ type: "reflection", data: { body: `${index} ${"a".repeat(15_000)}` } }));
      const medium = await post("batch", agent.auth, { items });
      expect(medium.status).toBe(200);
      expect(medium.body.counts.created).toBe(20);

      const big = Array.from({ length: 60 }, () => ({ type: "reflection", data: { body: "b".repeat(19_000) } }));
      expectError(await post("batch", agent.auth, { items: big }), 413, "PAYLOAD_TOO_LARGE");
      await expect(prisma.lifeReflection.count({ where: { userId: ada.id } })).resolves.toBe(20);
    });
  });

  /* ------------------------------------------------- size and validation */

  describe("size limits and validation", () => {
    it("refuses bodies over 256 KB with 413", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const huge = JSON.stringify(outcomeBody({ description: "x".repeat(300_000) }));
      expectError(await call("outcomes", "POST", agent.auth, { rawBody: huge }), 413, "PAYLOAD_TOO_LARGE");
      expectError(
        await call("outcomes", "POST", agent.auth, { rawBody: JSON.stringify(outcomeBody()), headers: { "content-length": String(300 * 1024) } }),
        413,
        "PAYLOAD_TOO_LARGE",
      );
      expectError(await call("threads", "POST", agent.auth, { rawBody: JSON.stringify({ title: "t", notes: "n".repeat(270_000) }) }), 413, "PAYLOAD_TOO_LARGE");
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(0);
    });

    it("rejects unsafe links, unknown enums and malformed input with a consistent envelope", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const auth = session(ada.id);
      const outcome = await createOutcomeAs(auth);

      const invalid = [
        await post("outcomes", agent.auth, outcomeBody({ evidence: [{ url: "javascript:alert(1)" }] })),
        await post("outcomeEvidence", agent.auth, { url: "javascript:alert(1)" }, { params: { id: outcome.id } }),
        await post("threads", agent.auth, { title: "Links", links: [{ label: "x", url: "data:text/html,hi" }] }),
        await post("activities", agent.auth, { summary: "Run", occurredAt: "2026-05-12T07:00:00Z", evidenceUrl: "javascript:void(0)" }),
        await post("events", agent.auth, { title: "Trip", startDate: "2026-05-12T07:00:00Z", mediaLinks: [{ label: "x", url: "vbscript:x" }] }),
        await post("outcomes", agent.auth, outcomeBody({ category: "trophy" })),
        await post("outcomes", agent.auth, outcomeBody({ visibility: "public" })),
        await post("threads", agent.auth, { title: "x", status: "failed" }),
        await post("activities", agent.auth, { summary: "Run", occurredAt: "2026-05-12T07:00:00Z", classification: "chores" }),
        await post("outcomes", agent.auth, { title: "No date" }),
        await post("resolve", auth, { entityType: "outcome", id: outcome.id, action: "approve" }),
        await call("settings", "PATCH", auth, { body: { timeZone: "Mars/Olympus" } }),
        await call("settings", "PATCH", auth, { body: { allocationProduction: 90 } }),
        await call("outcomes", "POST", agent.auth, { rawBody: "{not json" }),
        await patch("outcome", auth, outcome.id, {}),
        await patch("outcome", auth, "not-an-id", { title: "x" }),
        await get("outcomes", auth, "/api/life/outcomes?status=won"),
        await get("outcomes", auth, "/api/life/outcomes?limit=1000"),
        await get("outcomes", auth, "/api/life/outcomes?cursor=../../etc"),
        await get("timeline", auth, "/api/life/timeline?kind=gossip"),
        await get("summaries", auth, "/api/life/summaries/daily", { period: "daily" }),
        await get("summaries", auth, "/api/life/summaries/weekly?date=someday", { period: "weekly" }),
        await call("data", "DELETE", auth, { body: { confirm: "yes please" } }),
      ];
      for (const response of invalid) {
        expectError(response, 400, "VALIDATION_ERROR");
      }
      expect(invalid[0].body.error.details).toBeTruthy();
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(1);
      await expect(prisma.lifeThread.count({ where: { userId: ada.id } })).resolves.toBe(0);
      await expect(prisma.lifeEvidence.count({ where: { userId: ada.id } })).resolves.toBe(0);
    });

    it("pages lists with a cursor", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      for (const day of [10, 11, 12]) await createOutcomeAs(auth, { title: `Run ${day}`, occurredAt: `2026-05-${day}T09:00:00Z` });
      const first = await get("outcomes", auth, "/api/life/outcomes?limit=2");
      expect(first.body.items.map((item: Json) => item.title)).toEqual(["Run 12", "Run 11"]);
      expect(first.body.nextCursor).toEqual(expect.any(String));
      const second = await get("outcomes", auth, `/api/life/outcomes?limit=2&cursor=${first.body.nextCursor}`);
      expect(second.body.items.map((item: Json) => item.title)).toEqual(["Run 10"]);
      expect(second.body.nextCursor).toBeNull();

      const timelineFirst = await get("timeline", auth, "/api/life/timeline?kind=outcome&limit=2");
      const timelineSecond = await get("timeline", auth, `/api/life/timeline?kind=outcome&limit=2&cursor=${timelineFirst.body.nextCursor}`);
      expect([...timelineFirst.body.items, ...timelineSecond.body.items].map((item: Json) => item.title)).toEqual(["Run 12", "Run 11", "Run 10"]);
    });
  });

  /* ------------------------------------------------------------ time zones */

  describe("time zones in summaries", () => {
    async function weeklyOutcomeIds(auth: Auth, date: string) {
      const response = await get("summaries", auth, `/api/life/summaries/weekly?date=${date}`, { period: "weekly" });
      expect(response.status, response.text).toBe(200);
      return { ids: response.body.outcomes.accomplished.map((item: Json) => item.id), body: response.body };
    }

    it("counts an outcome at 23:30 on Sunday in that local week", async () => {
      const ada = await createTestUser("ada", "America/Los_Angeles");
      const grace = await createTestUser("grace", "UTC");
      // Sunday 17 May 2026, 23:30 in Los Angeles (Monday 06:30 UTC).
      const occurredAt = "2026-05-18T06:30:00.000Z";
      const adaOutcome = await createOutcomeAs(session(ada.id), { occurredAt });
      const graceOutcome = await createOutcomeAs(session(grace.id), { occurredAt });

      const adaWeek = await weeklyOutcomeIds(session(ada.id), "2026-05-13");
      expect(adaWeek.ids).toEqual([adaOutcome.id]);
      expect(adaWeek.body).toMatchObject({
        timeZone: "America/Los_Angeles",
        start: "2026-05-11T07:00:00.000Z",
        end: "2026-05-18T07:00:00.000Z",
        quiet: false,
      });
      expect((await weeklyOutcomeIds(session(ada.id), "2026-05-18")).ids).toEqual([]);

      // The same instant is in the following week for a person in UTC.
      expect((await weeklyOutcomeIds(session(grace.id), "2026-05-13")).ids).toEqual([]);
      expect((await weeklyOutcomeIds(session(grace.id), "2026-05-18")).ids).toEqual([graceOutcome.id]);

      // Tokens get the person's zone too.
      const agent = await tokenFor(ada.id, ["life:read"]);
      expect((await weeklyOutcomeIds(agent.auth, "2026-05-13")).ids).toEqual([adaOutcome.id]);
    });

    it("uses the half-hour offset of Asia/Kolkata", async () => {
      const ada = await createTestUser("ada", "Asia/Kolkata");
      // 00:30 on Monday 11 May in India; still Sunday in UTC.
      const outcome = await createOutcomeAs(session(ada.id), { occurredAt: "2026-05-10T19:00:00.000Z" });
      const week = await weeklyOutcomeIds(session(ada.id), "2026-05-11");
      expect(week.ids).toEqual([outcome.id]);
      expect(week.body.start).toBe("2026-05-10T18:30:00.000Z");
      expect((await weeklyOutcomeIds(session(ada.id), "2026-05-10")).ids).toEqual([]);
    });

    it("follows Europe/London across the spring DST change in monthly summaries", async () => {
      const ada = await createTestUser("ada", "Europe/London");
      // 00:30 BST on 1 April 2026.
      const april = await createOutcomeAs(session(ada.id), { title: "April fool run", occurredAt: "2026-03-31T23:30:00.000Z" });
      const march = await createOutcomeAs(session(ada.id), { title: "Clocks change run", occurredAt: "2026-03-29T00:30:00.000Z" });

      const marchSummary = await get("summaries", session(ada.id), "/api/life/summaries/monthly?date=2026-03-15", { period: "monthly" });
      expect(marchSummary.body).toMatchObject({ start: "2026-03-01T00:00:00.000Z", end: "2026-03-31T23:00:00.000Z" });
      expect(marchSummary.body.outcomes.accomplished.map((item: Json) => item.id)).toEqual([march.id]);
      const aprilSummary = await get("summaries", session(ada.id), "/api/life/summaries/monthly?date=2026-04-15", { period: "monthly" });
      expect(aprilSummary.body.outcomes.accomplished.map((item: Json) => item.id)).toEqual([april.id]);
    });

    it("starts Pacific/Auckland years in local time, in summaries and the timeline", async () => {
      const ada = await createTestUser("ada", "Pacific/Auckland");
      // 01:00 on New Year's Day 2027 in Auckland; still 31 December 2026 in UTC.
      const newYear = await createOutcomeAs(session(ada.id), { title: "New Year swim", occurredAt: "2026-12-31T12:00:00.000Z" });
      const late2026 = await createOutcomeAs(session(ada.id), { title: "December swim", occurredAt: "2026-12-31T10:00:00.000Z" });

      const year2026 = await get("summaries", session(ada.id), "/api/life/summaries/annual?date=2026-06-01", { period: "annual" });
      expect(year2026.body).toMatchObject({ start: "2025-12-31T11:00:00.000Z", end: "2026-12-31T11:00:00.000Z" });
      expect(year2026.body.outcomes.accomplished.map((item: Json) => item.id)).toEqual([late2026.id]);
      expect(year2026.body.prompts.map((prompt: Json) => prompt.key)).toContain("carryForward");
      const year2027 = await get("summaries", session(ada.id), "/api/life/summaries/annual?date=2027-01-01", { period: "annual" });
      expect(year2027.body.outcomes.accomplished.map((item: Json) => item.id)).toEqual([newYear.id]);

      const timeline2027 = await get("timeline", session(ada.id), "/api/life/timeline?year=2027&kind=outcome&includeFuture=true");
      expect(timeline2027.body.items.map((item: Json) => item.id)).toEqual([newYear.id]);
      const timeline2026 = await get("timeline", session(ada.id), "/api/life/timeline?year=2026&kind=outcome&includeFuture=true");
      expect(timeline2026.body.items.map((item: Json) => item.id)).toEqual([late2026.id]);
    });

    it("reads from/to query dates on the person's calendar", async () => {
      const ada = await createTestUser("ada", "Pacific/Auckland");
      const newYear = await createOutcomeAs(session(ada.id), { title: "New Year swim", occurredAt: "2026-12-31T12:00:00.000Z" });
      const late2026 = await createOutcomeAs(session(ada.id), { title: "December swim", occurredAt: "2026-12-31T10:00:00.000Z" });

      // to=2026-12-31 includes all of 31 December in Auckland, and nothing from 1 January.
      const december = await get("outcomes", session(ada.id), "/api/life/outcomes?from=2026-12-01&to=2026-12-31");
      expect(december.body.items.map((item: Json) => item.id)).toEqual([late2026.id]);
      const january = await get("outcomes", session(ada.id), "/api/life/outcomes?from=2027-01&to=2027-01");
      expect(january.body.items.map((item: Json) => item.id)).toEqual([newYear.id]);
      // An instant is still read as that instant, with to exclusive.
      const instant = await get("outcomes", session(ada.id), "/api/life/outcomes?from=2026-12-31T11:00:00Z&to=2026-12-31T12:00:00Z");
      expect(instant.body.items.map((item: Json) => item.id)).toEqual([]);
      expectError(await get("outcomes", session(ada.id), "/api/life/outcomes?from=2026-13-01"), 400, "VALIDATION_ERROR");
    });

    it("moves the boundaries when the person changes their time zone", async () => {
      const ada = await createTestUser("ada", "UTC");
      const outcome = await createOutcomeAs(session(ada.id), { occurredAt: "2026-05-18T06:30:00.000Z" });
      expect((await weeklyOutcomeIds(session(ada.id), "2026-05-13")).ids).toEqual([]);
      const updated = await call("settings", "PATCH", session(ada.id), { body: { timeZone: "America/Los_Angeles" } });
      expect(updated.body.settings.timeZone).toBe("America/Los_Angeles");
      expect((await weeklyOutcomeIds(session(ada.id), "2026-05-13")).ids).toEqual([outcome.id]);
    });

    it("describes a quiet period as quiet", async () => {
      const ada = await createTestUser("ada", "Europe/London");
      const summary = await get("summaries", session(ada.id), "/api/life/summaries/weekly?date=2026-02-02", { period: "weekly" });
      expect(summary.body).toMatchObject({ quiet: true, quietNote: expect.any(String) });
      expect(summary.text).not.toMatch(/streak|score/i);
    });
  });

  /* -------------------------------------------------------------- AI usage */

  describe("AI usage", () => {
    it("keeps measures separate, unknown as null, and excludes enjoyment", async () => {
      const ada = await createTestUser("ada", "America/Los_Angeles");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const at = "2026-05-12T17:00:00.000Z";
      await post("activities", agent.auth, { summary: "Refactor game loop", occurredAt: at, classification: "production", humanMinutes: 60, aiRuntimeMinutes: 240, agentCount: 3, tokenCount: 120_000, aiInvolvement: "substantial" });
      await post("activities", agent.auth, { summary: "Tune agent prompts", occurredAt: at, classification: "optimization", aiRuntimeMinutes: 30, aiInvolvement: "primary" });
      await post("activities", agent.auth, { summary: "Benchmark models", occurredAt: at, classification: "exploration", humanMinutes: 20, aiInvolvement: "light" });
      await post("activities", agent.auth, { summary: "Play a game", occurredAt: at, classification: "enjoyment", humanMinutes: 300, aiInvolvement: "none" });
      await post("activities", agent.auth, { summary: "Something", occurredAt: at, aiInvolvement: "light" });

      // The allocation is off and empty until the person describes one.
      const unset = await get("aiUsage", agent.auth, "/api/life/ai-usage?period=monthly&date=2026-05-15");
      expect(unset.body.allocation).toBeNull();
      const described = await call("settings", "PATCH", session(ada.id), {
        body: { allocationEnabled: true, allocationProduction: 70, allocationOptimization: 20, allocationExploration: 10 },
      });
      expect(described.status, described.text).toBe(200);

      const usage = await get("aiUsage", agent.auth, "/api/life/ai-usage?period=monthly&date=2026-05-15");
      expect(usage.status, usage.text).toBe(200);
      expect(usage.body).toMatchObject({ enabled: false, timeZone: "America/Los_Angeles", range: { start: "2026-05-01T07:00:00.000Z", end: "2026-06-01T07:00:00.000Z" } });
      expect(usage.body.byClassification.production).toEqual({
        activities: 1,
        humanMinutes: 60,
        humanMinutesUnknownCount: 0,
        humanMinutesEstimatedCount: 0,
        aiRuntimeMinutes: 240,
        agentRuns: 3,
        tokens: 120_000,
      });
      expect(usage.body.byClassification.optimization).toMatchObject({ humanMinutes: null, humanMinutesUnknownCount: 1, aiRuntimeMinutes: 30, tokens: null });
      expect(usage.body.byClassification.exploration).toMatchObject({ humanMinutes: 20, aiRuntimeMinutes: null, agentRuns: null });
      expect(usage.body.allocation).toMatchObject({
        described: { production: 70, optimization: 20, exploration: 10 },
        excluded: { enjoyment: 1, unclassified: 1 },
        actual: { byActivityCount: { production: 33, optimization: 33, exploration: 33 }, byHumanMinutes: null },
      });

      const ranged = await get("aiUsage", agent.auth, "/api/life/ai-usage?from=2026-05-12T00:00:00Z&to=2026-05-13T00:00:00Z");
      expect(ranged.body.byClassification.production.activities).toBe(1);
      expectError(await get("aiUsage", agent.auth, "/api/life/ai-usage?from=2026-05-13T00:00:00Z&to=2026-05-12T00:00:00Z"), 400, "VALIDATION_ERROR");

      await call("settings", "PATCH", session(ada.id), { body: { aiUsageEnabled: true, allocationEnabled: false } });
      const summary = await get("summaries", session(ada.id), "/api/life/summaries/monthly?date=2026-05-15", { period: "monthly" });
      expect(summary.body.aiUsage).toMatchObject({ enabled: true, allocation: null });
      expect(summary.body.activities).toMatchObject({ count: 5, humanMinutes: 380, humanMinutesUnknownCount: 2 });
    });
  });

  /* ------------------------------------------------- goals and reflections */

  describe("goals", () => {
    it("reports null progress for qualitative goals and records status changes without failure", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const thread = await createThreadAs(auth);
      const qualitative = (await post("threadGoals", auth, { title: "Feel at home in the water" }, { params: { id: thread.id } })).body.goal;
      expect(qualitative).toMatchObject({ measurable: false, progress: null, status: "open" });
      const numeric = (await post("threadGoals", auth, { title: "Swim 20 lengths", targetValue: 20, kind: "milestone" }, { params: { id: thread.id } })).body.goal;
      expect(numeric).toMatchObject({ measurable: true, progress: null });

      const observed = await post("goalObservations", auth, { value: 5, note: "First proper session" }, { params: { id: numeric.id } });
      expect(observed.status).toBe(201);
      expect(observed.body.goal).toMatchObject({ currentValue: 5, progress: 0.25, observations: [expect.objectContaining({ value: 5 })] });

      expectError(await patch("goal", auth, qualitative.id, { status: "failed" }), 400, "VALIDATION_ERROR");
      const letGo = await patch("goal", auth, qualitative.id, { status: "let_go", statusNote: "I prefer running now" });
      expect(letGo.body.goal).toMatchObject({ status: "let_go", statusNote: "I prefer running now", achievedAt: null });
      const achieved = await patch("goal", auth, numeric.id, { status: "achieved" });
      expect(achieved.body.goal.achievedAt).toEqual(expect.any(String));

      const changes = await prisma.lifeChange.findMany({ where: { userId: ada.id, entityType: "goal" }, orderBy: { createdAt: "asc" } });
      expect(changes.map((change) => change.action)).toEqual(expect.arrayContaining(["created", "observed", "status:let_go", "status:achieved"]));
      expect(changes.map((change) => change.action).join(" ")).not.toMatch(/fail/);

      const summary = await get("summaries", auth, "/api/life/summaries/weekly", { period: "weekly" });
      expect(summary.body.goals.map((goal: Json) => goal.status).sort()).toEqual(["achieved", "let_go"]);
      const timeline = await get("timeline", auth, "/api/life/timeline?kind=goal");
      expect(timeline.body.items.map((item: Json) => item.id)).toEqual([numeric.id]);

      // Thread status changes are kept in its history.
      await patch("thread", auth, thread.id, { status: "paused", changeNote: "Pool closed for the summer" });
      const detail = await get("thread", auth, undefined, { id: thread.id });
      expect(detail.body.history.map((entry: Json) => entry.action)).toContain("status:paused");
      expect(detail.body.goals).toHaveLength(2);
    });
  });

  describe("reflections", () => {
    it("lets the person keep, correct or dismiss an agent's interpretation", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"], "Hermes");
      const auth = session(ada.id);
      const thread = await createThreadAs(auth);
      const interpretation = (await post("reflections", agent.auth, { body: "Ada swims to relieve stress", threadId: thread.id, kind: "motivation" })).body.reflection;
      const keep = (await post("reflections", agent.auth, { body: "Mornings suit Ada" })).body.reflection;
      const dismiss = (await post("reflections", agent.auth, { body: "Ada dislikes cold water" })).body.reflection;

      expectError(await post("resolve", auth, { entityType: "reflection", id: interpretation.id, action: "correct" }), 400, "VALIDATION_ERROR");
      expectError(await post("resolve", agent.auth, { entityType: "reflection", id: interpretation.id, action: "correct", correction: "x" }), 403, "FORBIDDEN");

      const corrected = await post("resolve", auth, { entityType: "reflection", id: interpretation.id, action: "correct", correction: "I swim because I enjoy it" });
      expect(corrected.status).toBe(200);
      expect(corrected.body.reflection).toMatchObject({
        body: "I swim because I enjoy it",
        authorType: "user",
        supersedesId: interpretation.id,
        threadId: thread.id,
        kind: "motivation",
        status: "active",
        reviewedAt: expect.any(String),
      });
      await expect(prisma.lifeReflection.findUniqueOrThrow({ where: { id: interpretation.id } })).resolves.toMatchObject({ status: "superseded" });

      const kept = await post("resolve", auth, { entityType: "reflection", id: keep.id, action: "confirm" });
      expect(kept.body.reflection).toMatchObject({ id: keep.id, authorType: "agent", status: "active", reviewedAt: expect.any(String) });
      const dismissed = await post("resolve", auth, { entityType: "reflection", id: dismiss.id, action: "dismiss" });
      expect(dismissed.body.reflection.status).toBe("dismissed");

      const pending = await get("pending", auth);
      expect(pending.body.counts.interpretations).toBe(0);
      const active = (await get("reflections", auth)).body.items.map((item: Json) => item.id).sort();
      expect(active).toEqual([corrected.body.reflection.id, keep.id].sort());
      const context = await get("context", agent.auth);
      expect(context.body.userPreferences.statements.map((item: Json) => item.body)).toEqual(["I swim because I enjoy it"]);
      expect(context.body.agentInterpretations.map((item: Json) => item.id)).toEqual([keep.id]);
    });
  });

  /* --------------------------------------------------------------- context */

  describe("context", () => {
    it("separates facts, plans, interpretations and unconfirmed claims and lists changes since a time", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write", "learning:read"]);
      const reader = await tokenFor(ada.id, ["life:read"]);
      const auth = session(ada.id);
      const thread = await createThreadAs(auth, { title: "Learn to swim", currentFocus: "Breathing" });
      await post("threadGoals", auth, { title: "Swim 20 lengths", targetValue: 20, currentValue: 10 }, { params: { id: thread.id } });
      const confirmed = await createOutcomeAs(auth, { occurredAt: new Date(Date.now() - 86_400_000).toISOString() });
      const reported = await createOutcomeAs(agent.auth, { title: "Maybe swam", occurredAt: new Date().toISOString(), dedupeKey: "pool:9" });
      const planned = await createOutcomeAs(auth, { title: "Open-water swim", status: "planned", occurredAt: new Date(Date.now() + 30 * 86_400_000).toISOString() });
      await post("events", auth, { title: "Swim camp", startDate: new Date(Date.now() + 60 * 86_400_000).toISOString() });

      const context = await get("context", agent.auth, "/api/life/context?windowDays=30&limit=10");
      expect(context.status).toBe(200);
      expect(context.body.currentFacts.threads).toEqual([
        expect.objectContaining({ id: thread.id, currentFocus: "Breathing", openGoals: [expect.objectContaining({ progress: 0.5 })] }),
      ]);
      expect(context.body.historicalFacts.outcomes.map((item: Json) => item.id)).toEqual([confirmed.id]);
      expect(context.body.unconfirmedClaims.outcomes.map((item: Json) => item.id)).toEqual([reported.id]);
      expect(context.body.futurePlans.outcomes.map((item: Json) => item.id)).toEqual([planned.id]);
      expect(context.body.futurePlans.events.map((item: Json) => item.title)).toEqual(["Swim camp"]);
      expect(context.body.window).toMatchObject({ days: 30, limitPerSection: 10 });
      expect(context.body.changesSince).toBeNull();
      expect(context.body.learning).not.toBeNull();
      expect((await get("context", reader.auth)).body.learning).toBeNull();

      const since = new Date().toISOString();
      await new Promise((resolve) => setTimeout(resolve, 5));
      await patch("thread", auth, thread.id, { currentFocus: "Flip turns" });
      const privateOutcome = await createOutcomeAs(auth, { title: "Private swim", visibility: "private" });
      const privateEvidence = (await post("outcomeEvidence", auth, { title: "Private photo" }, { params: { id: privateOutcome.id } })).body.evidence;
      const changes = await get("context", reader.auth, `/api/life/context?since=${encodeURIComponent(since)}`);
      const items = changes.body.changesSince.items;
      expect(items).toEqual([expect.objectContaining({ entityType: "thread", entityId: thread.id, action: "updated", fields: ["currentFocus"], actorType: "user" })]);
      expect(changes.text).not.toContain(privateOutcome.id);
      expect(changes.text).not.toContain(privateEvidence.id);
      const sessionChanges = await get("context", auth, `/api/life/context?since=${encodeURIComponent(since)}`);
      expect(sessionChanges.body.changesSince.items.map((item: Json) => item.entityId)).toEqual(
        expect.arrayContaining([thread.id, privateOutcome.id, privateEvidence.id]),
      );
    });

    it("gives summaries learning data only with learning:read", async () => {
      const ada = await createTestUser("ada");
      const lifeOnly = await tokenFor(ada.id, ["life:read"]);
      const withLearning = await tokenFor(ada.id, ["life:read", "learning:read"]);
      expect((await get("summaries", lifeOnly.auth, "/api/life/summaries/weekly", { period: "weekly" })).body.learning).toBeNull();
      expect((await get("summaries", withLearning.auth, "/api/life/summaries/weekly", { period: "weekly" })).body.learning).toMatchObject({ minutesLogged: 0 });
      expect((await get("summaries", session(ada.id), "/api/life/summaries/weekly", { period: "weekly" })).body.learning).toMatchObject({ minutesLogged: 0 });
    });
  });

  /* ------------------------------------------------------ export, deletion */

  describe("export and deletion", () => {
    it("exports all life data without token ids", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write", "life:reviews"]);
      const auth = session(ada.id);
      const domain = (await post("domains", auth, { name: "Health & fitness" })).body.domain;
      const thread = await createThreadAs(auth, { domainIds: [domain.id] });
      await post("threadGoals", auth, { title: "Swim 20 lengths", targetValue: 20 }, { params: { id: thread.id } });
      const outcome = await createOutcomeAs(agent.auth, { evidence: [{ url: "https://example.com/swim" }], visibility: "private" });
      await post("activities", agent.auth, { summary: "Pool", occurredAt: "2026-05-12T07:00:00Z" });
      await post("events", agent.auth, { title: "Swim camp", startDate: "2026-05-12T07:00:00Z" });
      await post("reflections", agent.auth, { body: "Likes water" });
      await post("reviews", agent.auth, { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "Watery week" });
      await patch("thread", agent.auth, thread.id, { title: "Proposed title" });

      const exported = await get("exportData", auth);
      expect(exported.status).toBe(200);
      expect(exported.headers.get("content-disposition")).toMatch(/^attachment; filename="throughline-life-\d{4}-\d{2}-\d{2}\.json"$/);
      expect(exported.headers.get("cache-control")).toBe("no-store");
      const data = exported.body;
      expect(data).toMatchObject({ format: "throughline-life-export", version: 1, account: { timeZone: "UTC" } });
      for (const [key, count] of Object.entries({ domains: 1, threads: 1, goals: 1, outcomes: 1, evidence: 1, activities: 1, events: 1, reflections: 1, reviews: 1, proposals: 1 })) {
        expect(data[key], key).toHaveLength(count);
      }
      expect(data.outcomes[0]).toMatchObject({ id: outcome.id, visibility: "private", sourceLabel: "Hermes" });
      expect(data.history.length).toBeGreaterThan(5);
      expect(exported.text).not.toContain(agent.id);
      expect(exported.text).not.toMatch(/"(sourceTokenId|tokenId|tokenHash|userId)"/);
    });

    it("deletes all life data, its history and life idempotency records, but keeps learning data and the account", async () => {
      const ada = await createTestUser("ada");
      const grace = await createTestUser("grace");
      const agent = await tokenFor(ada.id, ["life:write", "life:reviews", "learning:write"]);
      const auth = session(ada.id);

      await post("agentImport", agent.auth, { idempotencyKey: "learning-key", curriculum: { name: "Learn front crawl" }, phases: [{ name: "Basics" }] });
      const domain = (await post("domains", auth, { name: "Health" })).body.domain;
      const thread = await createThreadAs(auth, { domainIds: [domain.id] });
      await post("threadGoals", auth, { title: "Swim", targetValue: 2 }, { params: { id: thread.id } });
      await post("outcomes", agent.auth, outcomeBody({ threadIds: [thread.id], evidence: [{ url: "https://example.com/a" }] }), { headers: { "Idempotency-Key": "life-key" } });
      await post("batch", agent.auth, { idempotencyKey: "batch-key", items: [{ type: "activity", data: { summary: "Pool", occurredAt: "2026-05-12T07:00:00Z" } }] });
      await post("events", auth, { title: "Swim camp", startDate: "2026-05-12T07:00:00Z" });
      await post("reflections", auth, { body: "Calm" });
      await post("reviews", agent.auth, { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "Week" });
      await patch("thread", agent.auth, thread.id, { title: "Proposal" });
      await call("settings", "PATCH", auth, { body: { aiUsageEnabled: true } });
      const graceThread = await createThreadAs(session(grace.id), { title: "Grace's thread" });

      expectError(await call("data", "DELETE", auth, { body: { confirm: "delete everything" } }), 400, "VALIDATION_ERROR");
      const deleted = await call("data", "DELETE", auth, { body: { confirm: "Delete my life data" } });
      expect(deleted.status).toBe(200);
      expect(deleted.body).toMatchObject({ deleted: true, counts: { threads: 1, outcomes: 1, activities: 1, proposals: 1, agentRequests: 2 } });

      const where = { where: { userId: ada.id } };
      const counts = await Promise.all([
        prisma.lifeDomain.count(where),
        prisma.lifeThread.count(where),
        prisma.lifeGoal.count(where),
        prisma.lifeOutcome.count(where),
        prisma.lifeEvidence.count(where),
        prisma.lifeActivity.count(where),
        prisma.lifeEvent.count(where),
        prisma.lifeReflection.count(where),
        prisma.lifeReview.count(where),
        prisma.lifeChange.count(where),
        prisma.lifeChangeProposal.count(where),
        prisma.lifeSettings.count(where),
        prisma.agentRequest.count({ where: { userId: ada.id, endpoint: { startsWith: "life:" } } }),
      ]);
      expect(counts).toEqual(new Array(counts.length).fill(0));
      await expect(prisma.user.count({ where: { id: ada.id } })).resolves.toBe(1);
      await expect(prisma.curriculum.count(where)).resolves.toBe(1);
      await expect(prisma.agentRequest.count({ where: { userId: ada.id, endpoint: "/api/agent/curriculums/import" } })).resolves.toBe(1);
      await expect(prisma.apiToken.count(where)).resolves.toBe(1);
      await expect(prisma.lifeThread.count({ where: { id: graceThread.id } })).resolves.toBe(1);

      // The life idempotency key can be used again: nothing points at deleted records.
      const reused = await post("outcomes", agent.auth, outcomeBody(), { headers: { "Idempotency-Key": "life-key" } });
      expect(reused.status).toBe(201);
    });

    it("deletes a single record's audit rows and proposals with it", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const auth = session(ada.id);
      const outcome = await createOutcomeAs(auth);
      await patch("outcome", auth, outcome.id, { significance: "First trail race" });
      const evidence = (await post("outcomeEvidence", auth, { url: "https://example.com/race" }, { params: { id: outcome.id } })).body.evidence;
      await patch("outcome", agent.auth, outcome.id, { title: "Proposed" });
      const ids = [outcome.id, evidence.id];
      expect(await prisma.lifeChange.count({ where: { entityId: { in: ids } } })).toBeGreaterThan(3);
      expect(await prisma.lifeChangeProposal.count({ where: { entityId: outcome.id } })).toBe(1);

      expect((await del("outcome", auth, outcome.id)).body).toEqual({ id: outcome.id, deleted: true });
      await expect(prisma.lifeChange.count({ where: { entityId: { in: ids } } })).resolves.toBe(0);
      await expect(prisma.lifeChangeProposal.count({ where: { entityId: outcome.id } })).resolves.toBe(0);
      await expect(prisma.lifeEvidence.count({ where: { id: evidence.id } })).resolves.toBe(0);
      expectError(await get("outcome", auth, undefined, { id: outcome.id }), 404, "NOT_FOUND");

      const thread = await createThreadAs(auth);
      const goal = (await post("threadGoals", auth, { title: "Swim" }, { params: { id: thread.id } })).body.goal;
      await patch("goal", auth, goal.id, { status: "achieved" });
      expect((await del("thread", auth, thread.id)).status).toBe(200);
      await expect(prisma.lifeChange.count({ where: { entityId: { in: [thread.id, goal.id] } } })).resolves.toBe(0);
      await expect(prisma.lifeGoal.count({ where: { id: goal.id } })).resolves.toBe(0);

      for (const [route, create] of [
        ["activity", () => post("activities", auth, { summary: "Swim", occurredAt: "2026-05-12T07:00:00Z" })],
        ["event", () => post("events", auth, { title: "Race", startDate: "2026-05-12T07:00:00Z" })],
        ["reflection", () => post("reflections", auth, { body: "Calm" })],
        ["review", () => post("reviews", auth, { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "Week" })],
      ] as const) {
        const created = await create();
        const id = created.body[route].id;
        expect((await del(route, auth, id)).status).toBe(200);
        await expect(prisma.lifeChange.count({ where: { entityId: id } })).resolves.toBe(0);
      }

      const domain = (await post("domains", auth, { name: "Health" })).body.domain;
      expect((await del("domain", auth, domain.id)).status).toBe(200);
      await expect(prisma.lifeChange.count({ where: { entityId: domain.id } })).resolves.toBe(0);
    });

    it("lets agents remove only evidence they added, and unverifies an outcome that loses all evidence", async () => {
      const ada = await createTestUser("ada");
      const hermes = await tokenFor(ada.id, ["life:write"], "Hermes");
      const muse = await tokenFor(ada.id, ["life:write"], "Muse");
      const auth = session(ada.id);
      const outcome = await createOutcomeAs(hermes.auth);
      const evidence = (await post("outcomeEvidence", hermes.auth, { url: "https://example.com/proof" }, { params: { id: outcome.id } })).body.evidence;
      await post("resolve", auth, { entityType: "outcome", id: outcome.id, action: "verify" });
      await expect(prisma.lifeOutcome.findUniqueOrThrow({ where: { id: outcome.id } })).resolves.toMatchObject({ status: "verified" });

      expectError(await del("evidence", muse.auth, evidence.id), 403, "FORBIDDEN");
      expect((await del("evidence", hermes.auth, evidence.id)).status).toBe(200);
      await expect(prisma.lifeOutcome.findUniqueOrThrow({ where: { id: outcome.id } })).resolves.toMatchObject({ status: "confirmed" });
    });
  });

  /* ------------------------------------------------- hidden-record guards */

  describe("hidden records stay hidden from tokens", () => {
    it("rejects links from an agent's record to a thread it cannot see", async () => {
      const ada = await createTestUser("ada");
      const hermes = await tokenFor(ada.id, ["life:write"]);
      const secret = await createThreadAs(session(ada.id), { title: "Private plan", visibility: "private" });
      const reflection = await post("reflections", hermes.auth, { body: "Seems to matter to them", threadId: secret.id });
      expectError(reflection, 400, "VALIDATION_ERROR");
      const activity = await post("activities", hermes.auth, {
        summary: "Sketched ideas",
        occurredAt: "2026-05-11T09:00:00.000Z",
        threadIds: [secret.id],
      });
      expectError(activity, 400, "VALIDATION_ERROR");
      const outcome = await post("outcomes", hermes.auth, outcomeBody({ threadIds: [secret.id] }));
      expectError(outcome, 400, "VALIDATION_ERROR");
    });

    it("does not replay a record the person has since made private", async () => {
      const ada = await createTestUser("ada");
      const hermes = await tokenFor(ada.id, ["life:write"]);
      const headers = { "idempotency-key": "replay-private-1" };
      const first = await post("outcomes", hermes.auth, outcomeBody(), { headers });
      expect(first.status).toBe(201);
      const hide = await patch("outcome", session(ada.id), first.body.outcome.id, { visibility: "private" });
      expect(hide.status, JSON.stringify(hide.body)).toBe(200);
      const replay = await post("outcomes", hermes.auth, outcomeBody(), { headers });
      expectError(replay, 409, "CONFLICT");
      expect(replay.text).not.toContain("Trail run");
    });

    it("does not corroborate a hidden outcome through a batch", async () => {
      const ada = await createTestUser("ada");
      const hermes = await tokenFor(ada.id, ["life:write"]);
      const created = await createOutcomeAs(hermes.auth, { dedupeKey: "fixture:batch-hidden" });
      await patch("outcome", session(ada.id), created.id, { visibility: "private" });
      const batch = await post("batch", hermes.auth, {
        items: [{ type: "outcome", data: outcomeBody({ dedupeKey: "fixture:batch-hidden" }) }],
      });
      expectError(batch, 409, "CONFLICT");
      await expect(prisma.lifeOutcome.findUniqueOrThrow({ where: { id: created.id } })).resolves.toMatchObject({
        corroborations: created.corroborations,
      });
    });

    it("keeps review visibility in the person's hands", async () => {
      const ada = await createTestUser("ada");
      const hermes = await tokenFor(ada.id, ["life:read", "life:reviews"]);
      const review = await post("reviews", hermes.auth, {
        period: "weekly",
        periodStart: "2026-05-11T00:00:00.000Z",
        body: "A steady week of fictional progress.",
      });
      expect(review.status, JSON.stringify(review.body)).toBe(201);
      const id = review.body.review.id;
      expectError(await patch("review", hermes.auth, id, { visibility: "standard" }), 403, "FORBIDDEN");
      expect((await patch("review", hermes.auth, id, { body: "A steady, quiet week." })).status).toBe(200);
    });
  });

  describe("reviews in the person's time zone", () => {
    it("reads a date-only periodStart as that local day and filters by period", async () => {
      const ada = await createTestUser("ada", "America/Los_Angeles");
      const response = await post("reviews", session(ada.id), {
        period: "weekly",
        periodStart: "2026-11-11",
        body: "Fictional notes for a November week.",
      });
      expect(response.status, JSON.stringify(response.body)).toBe(201);
      // Wednesday 11 Nov 2026 falls in the week that starts Monday 9 Nov, local midnight = 08:00 UTC.
      expect(response.body.review.periodStart).toBe("2026-11-09T08:00:00.000Z");
      expect(response.body.review.periodEnd).toBe("2026-11-16T08:00:00.000Z");

      const inWeek = await get("reviews", session(ada.id), "/api/life/reviews?period=weekly&from=2026-11-09T08:00:00.000Z&to=2026-11-16T08:00:00.000Z");
      expect(inWeek.body.items).toHaveLength(1);
      const otherWeek = await get("reviews", session(ada.id), "/api/life/reviews?period=weekly&from=2026-11-16T08:00:00.000Z");
      expect(otherWeek.body.items).toHaveLength(0);
    });
  });

  describe("evidence bookkeeping", () => {
    it("bumps the outcome version and records why a verified outcome went back to confirmed", async () => {
      const ada = await createTestUser("ada");
      const outcome = await createOutcomeAs(session(ada.id));
      const evidence = await post("outcomeEvidence", session(ada.id), { kind: "url", url: "https://example.test/proof" }, { params: { id: outcome.id } });
      expect(evidence.status, JSON.stringify(evidence.body)).toBe(201);
      const afterAdd = await prisma.lifeOutcome.findUniqueOrThrow({ where: { id: outcome.id } });
      expect(afterAdd.version).toBeGreaterThan(outcome.version);
      const evidenceId = evidence.body.evidence?.id ?? evidence.body.id;
      expect((await del("evidence", session(ada.id), evidenceId)).status).toBe(200);
      const afterRemove = await prisma.lifeOutcome.findUniqueOrThrow({ where: { id: outcome.id } });
      expect(afterRemove.version).toBeGreaterThan(afterAdd.version);
    });
  });

  /* ------------------------------------------------- review regressions */

  describe("only the person changes visibility", () => {
    it("refuses an agent's visibility change on every record it may otherwise edit", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write", "life:sensitive", "life:reviews"]);
      const activity = await post("activities", agent.auth, { summary: "Glaze test tiles", occurredAt: "2026-05-12T07:00:00Z" });
      const event = await post("events", agent.auth, { title: "Pottery open day", startDate: "2026-05-12T07:00:00Z" });
      const reflection = await post("reflections", agent.auth, { body: "Glazing seems calming.", kind: "observation" });
      const review = await post("reviews", agent.auth, { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "A week at the wheel." });
      const thread = await post("threads", agent.auth, { title: "Throw a teapot" });
      const outcome = await post("outcomes", agent.auth, outcomeBody({ title: "First lidded jar" }));
      for (const created of [activity, event, reflection, review, thread, outcome]) expect(created.status, created.text).toBe(201);

      const attempts = [
        await patch("activity", agent.auth, activity.body.activity.id, { visibility: "sensitive" }),
        await patch("event", agent.auth, event.body.event.id, { visibility: "sensitive" }),
        await patch("reflection", agent.auth, reflection.body.reflection.id, { visibility: "sensitive" }),
        await patch("review", agent.auth, review.body.review.id, { visibility: "sensitive" }),
        await patch("thread", agent.auth, thread.body.thread.id, { visibility: "sensitive" }),
        await patch("outcome", agent.auth, outcome.body.outcome.id, { visibility: "sensitive" }),
      ];
      for (const response of attempts) expectError(response, 403, "FORBIDDEN");
      for (const table of ["lifeActivity", "lifeEvent", "lifeReflection", "lifeReview", "lifeThread", "lifeOutcome"] as const) {
        const delegate = prisma[table] as unknown as { count(args: unknown): Promise<number> };
        await expect(delegate.count({ where: { userId: ada.id, visibility: { not: "standard" } } })).resolves.toBe(0);
      }
      await expect(prisma.lifeChangeProposal.count({ where: { userId: ada.id } })).resolves.toBe(0);

      // The person still can.
      expect((await patch("activity", session(ada.id), activity.body.activity.id, { visibility: "private" })).status).toBe(200);
    });
  });

  describe("single-record deletes leave nothing behind", () => {
    it("purges idempotency rows for the deleted record so its key cannot replay it", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const headers = { "idempotency-key": "kiln-firing-1" };
      const first = await post("activities", agent.auth, { summary: "Bisque firing", occurredAt: "2026-05-12T07:00:00Z" }, { headers });
      expect(first.status).toBe(201);
      await expect(prisma.agentRequest.count({ where: { userId: ada.id, resourceKey: first.body.activity.id } })).resolves.toBe(1);

      expect((await del("activity", session(ada.id), first.body.activity.id)).status).toBe(200);
      await expect(prisma.agentRequest.count({ where: { userId: ada.id, resourceKey: first.body.activity.id } })).resolves.toBe(0);
      // The same key now records afresh instead of replaying a deleted record.
      const again = await post("activities", agent.auth, { summary: "Bisque firing", occurredAt: "2026-05-12T07:00:00Z" }, { headers });
      expect(again.status, again.text).toBe(201);
      expect(again.body.activity.id).not.toBe(first.body.activity.id);
    });

    it("deletes a thread's goals' evidence history, its proposals' history and their idempotency rows", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const thread = await createThreadAs(session(ada.id), { title: "Throw a teapot" });
      const goal = await post("threadGoals", session(ada.id), { title: "Pull a spout" }, { params: { id: thread.id } });
      expect(goal.status, goal.text).toBe(201);
      const goalId = goal.body.goal.id;
      const evidence = await post("goalEvidence", agent.auth, { title: "Photo of the spout", idempotencyKey: "spout-photo" }, { params: { id: goalId } });
      expect(evidence.status, evidence.text).toBe(201);
      const observation = await post("goalObservations", agent.auth, { note: "Spout holds its shape", idempotencyKey: "spout-note" }, { params: { id: goalId } });
      expect(observation.status, observation.text).toBe(201);
      const proposal = await patch("thread", agent.auth, thread.id, { title: "Throw a tea set" });
      expect(proposal.status, proposal.text).toBe(202);
      const proposalId = proposal.body.proposal.id;
      await expect(prisma.lifeChange.count({ where: { userId: ada.id, entityId: { in: [evidence.body.evidence.id, proposalId] } } })).resolves.toBeGreaterThan(0);

      expect((await del("thread", session(ada.id), thread.id)).status).toBe(200);
      await expect(
        prisma.lifeChange.count({ where: { userId: ada.id, entityId: { in: [thread.id, goalId, evidence.body.evidence.id, proposalId] } } }),
      ).resolves.toBe(0);
      await expect(prisma.agentRequest.count({ where: { userId: ada.id, endpoint: { startsWith: "life:" } } })).resolves.toBe(0);
      await expect(prisma.lifeEvidence.count({ where: { userId: ada.id } })).resolves.toBe(0);
    });

    it("deletes a goal's evidence history with the goal", async () => {
      const ada = await createTestUser("ada");
      const thread = await createThreadAs(session(ada.id));
      const goal = await post("threadGoals", session(ada.id), { title: "Swim 400 m" }, { params: { id: thread.id } });
      const evidence = await post("goalEvidence", session(ada.id), { title: "Pool log" }, { params: { id: goal.body.goal.id } });
      expect(evidence.status).toBe(201);
      expect((await del("goal", session(ada.id), goal.body.goal.id)).status).toBe(200);
      await expect(prisma.lifeChange.count({ where: { userId: ada.id, entityId: evidence.body.evidence.id } })).resolves.toBe(0);
    });
  });

  describe("hidden links, counts and filters", () => {
    it("leaves hidden threads, outcomes and activities out of links, counts and filters", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const reader = await tokenFor(ada.id, ["life:read"]);
      const open = await createThreadAs(auth, { title: "Open studio" });
      const hidden = await createThreadAs(auth, { title: "Private studio", visibility: "private" });
      const outcome = await createOutcomeAs(auth, { title: "Sold a bowl", threadIds: [open.id, hidden.id] });
      await createOutcomeAs(auth, { title: "Private sale", threadIds: [open.id], visibility: "private" });
      const activity = await post("activities", auth, {
        summary: "Wedge clay",
        occurredAt: "2026-05-12T07:00:00Z",
        threadIds: [open.id, hidden.id],
        outcomeIds: [outcome.id],
      });
      await post("reflections", auth, { body: "Quiet hours help.", threadId: hidden.id });

      const seenOutcome = await get("outcome", reader.auth, undefined, { id: outcome.id });
      expect(seenOutcome.body.outcome.threadIds).toEqual([open.id]);
      const seenActivity = await get("activity", reader.auth, undefined, { id: activity.body.activity.id });
      expect(seenActivity.body.activity.threadIds).toEqual([open.id]);
      const seenThread = await get("thread", reader.auth, undefined, { id: open.id });
      expect(seenThread.body.thread.counts.outcomes).toBe(1);
      const reflections = await get("reflections", reader.auth, "/api/life/reflections");
      expect(reflections.body.items).toEqual([expect.objectContaining({ threadId: null })]);
      // The person sees everything.
      expect((await get("thread", auth, undefined, { id: open.id })).body.thread.counts.outcomes).toBe(2);

      for (const route of ["outcomes", "activities", "events", "reflections"]) {
        expectError(await get(route, reader.auth, `/api/life/${route}?threadId=${hidden.id}`), 404, "NOT_FOUND");
      }
      expectError(await get("timeline", reader.auth, `/api/life/timeline?threadId=${hidden.id}`), 404, "NOT_FOUND");
    });

    it("keeps a hidden link when an agent replaces the links it can see", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const hidden = await createThreadAs(session(ada.id), { title: "Private studio", visibility: "private" });
      const open = await createThreadAs(session(ada.id), { title: "Open studio" });
      const activity = await post("activities", agent.auth, { summary: "Trim feet", occurredAt: "2026-05-12T07:00:00Z" });
      await prisma.lifeActivityThread.create({ data: { activityId: activity.body.activity.id, threadId: hidden.id } });
      const updated = await patch("activity", agent.auth, activity.body.activity.id, { threadIds: [open.id] });
      expect(updated.status, updated.text).toBe(200);
      expect(updated.body.activity.threadIds).toEqual([open.id]);
      const links = await prisma.lifeActivityThread.findMany({ where: { activityId: activity.body.activity.id } });
      expect(links.map((link) => link.threadId).sort()).toEqual([hidden.id, open.id].sort());
    });

    it("returns a linked curriculum's details only to tokens that may read learning data", async () => {
      const ada = await createTestUser("ada");
      const curriculum = await importCurriculum(ada.id, { curriculum: { name: "Learn front crawl" }, phases: [] });
      const thread = await createThreadAs(session(ada.id), { curriculumId: curriculum.id });
      const lifeOnly = await tokenFor(ada.id, ["life:read"]);
      const both = await tokenFor(ada.id, ["life:read", "learning:read"]);
      const plain = await get("thread", lifeOnly.auth, undefined, { id: thread.id });
      expect(plain.body.thread.curriculumId).toBe(curriculum.id);
      expect(plain.body.thread.curriculum ?? null).toBeNull();
      const withLearning = await get("thread", both.auth, undefined, { id: thread.id });
      expect(withLearning.body.thread.curriculum).toMatchObject({ id: curriculum.id, name: "Learn front crawl" });
    });
  });

  describe("agent limits on routine fields and outcome status", () => {
    it("lets an agent fill empty notes and links but not replace or clear them", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const thread = await createThreadAs(session(ada.id), { title: "Throw a teapot" });

      const filled = await patch("thread", agent.auth, thread.id, { notes: "Use the speckled stoneware.", currentFocus: "Spouts" });
      expect(filled.status, filled.text).toBe(200);
      const replaced = await patch("thread", agent.auth, thread.id, { notes: "Use porcelain instead." });
      expect(replaced.status, replaced.text).toBe(202);
      const cleared = await patch("thread", agent.auth, thread.id, { notes: null });
      expect(cleared.status, cleared.text).toBe(202);
      const links = await patch("thread", agent.auth, thread.id, { links: [{ label: "Glaze notes", url: "https://example.test/glaze" }] });
      expect(links.status, links.text).toBe(200);
      const clearedLinks = await patch("thread", agent.auth, thread.id, { links: [] });
      expect(clearedLinks.status, clearedLinks.text).toBe(202);
      const focus = await patch("thread", agent.auth, thread.id, { currentFocus: "Lids" });
      expect(focus.status, focus.text).toBe(200);
      await expect(prisma.lifeThread.findUniqueOrThrow({ where: { id: thread.id } })).resolves.toMatchObject({
        notes: "Use the speckled stoneware.",
        currentFocus: "Lids",
      });
    });

    it("never lets an agent dismiss an outcome or undo the person's confirmation", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const own = await createOutcomeAs(agent.auth, { title: "Glaze firing went well" });
      expectError(await patch("outcome", agent.auth, own.id, { status: "dismissed" }), 403, "FORBIDDEN");
      const confirmed = await createOutcomeAs(session(ada.id), { title: "Finished the teapot" });
      expectError(await patch("outcome", agent.auth, confirmed.id, { status: "reported" }), 403, "FORBIDDEN");
      expectError(await patch("outcome", agent.auth, confirmed.id, { status: "planned" }), 403, "FORBIDDEN");
      await expect(prisma.lifeOutcome.findUniqueOrThrow({ where: { id: confirmed.id } })).resolves.toMatchObject({ status: "confirmed" });
      await expect(prisma.lifeOutcome.findUniqueOrThrow({ where: { id: own.id } })).resolves.toMatchObject({ status: "reported" });
    });

    it("refuses agent evidence that claims to be the person's confirmation, on every path", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const outcome = await createOutcomeAs(agent.auth, { title: "Raku firing", dedupeKey: "raku-1" });
      const claim = { kind: "user_confirmation", title: "Ada said so" };
      expectError(await post("outcomeEvidence", agent.auth, claim, { params: { id: outcome.id } }), 403, "FORBIDDEN");
      expectError(await post("outcomes", agent.auth, outcomeBody({ title: "Another", evidence: [claim] })), 403, "FORBIDDEN");
      const batch = await post("batch", agent.auth, {
        items: [{ type: "outcome", data: outcomeBody({ title: "Raku firing", dedupeKey: "raku-1", evidence: [claim] }) }],
      });
      expectError(batch, 403, "FORBIDDEN");
      await expect(prisma.lifeEvidence.count({ where: { userId: ada.id } })).resolves.toBe(0);
      // The person may record their own confirmation.
      expect((await post("outcomeEvidence", session(ada.id), claim, { params: { id: outcome.id } })).status).toBe(201);
    });

    it("records who did the work as unknown when an agent does not say", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      expect((await createOutcomeAs(agent.auth)).contribution).toBe("unknown");
      expect((await createOutcomeAs(agent.auth, { contribution: "ai_assisted" })).contribution).toBe("ai_assisted");
      expect((await createOutcomeAs(session(ada.id))).contribution).toBe("human");
    });
  });

  describe("not found before forbidden", () => {
    it("answers 404 for reviews and evidence the token cannot see", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const agent = await tokenFor(ada.id, ["life:write", "life:reviews"]);
      const review = await post("reviews", auth, { period: "weekly", periodStart: "2026-05-11T00:00:00Z", body: "Private week.", visibility: "sensitive" });
      expect(review.status).toBe(201);
      expectError(await patch("review", agent.auth, review.body.review.id, { body: "Edited" }), 404, "NOT_FOUND");
      expectError(await del("review", agent.auth, review.body.review.id), 404, "NOT_FOUND");

      const outcome = await createOutcomeAs(auth, { visibility: "private" });
      const outcomeEvidence = await post("outcomeEvidence", auth, { title: "Receipt" }, { params: { id: outcome.id } });
      expectError(await del("evidence", agent.auth, outcomeEvidence.body.evidence.id), 404, "NOT_FOUND");

      const thread = await createThreadAs(auth, { visibility: "private" });
      const goal = await post("threadGoals", auth, { title: "Hidden goal" }, { params: { id: thread.id } });
      const goalEvidence = await post("goalEvidence", auth, { title: "Hidden proof" }, { params: { id: goal.body.goal.id } });
      expectError(await del("evidence", agent.auth, goalEvidence.body.evidence.id), 404, "NOT_FOUND");
      await expect(prisma.lifeEvidence.count({ where: { userId: ada.id } })).resolves.toBe(2);
      await expect(prisma.lifeReview.count({ where: { userId: ada.id } })).resolves.toBe(1);
    });
  });

  describe("browser session writes", () => {
    it("refuses a session write from another origin or with no origin information", async () => {
      const ada = await createTestUser("ada");
      const evil = await call("threads", "POST", session(ada.id), { body: { title: "x" }, headers: { origin: "https://evil.example" } });
      expectError(evil, 403, "FORBIDDEN");
      const forwarded = await call("threads", "POST", session(ada.id), {
        body: { title: "x" },
        headers: { origin: "https://evil.example", "x-forwarded-host": "evil.example" },
      });
      expectError(forwarded, 403, "FORBIDDEN");
      const bare = await call("threads", "POST", session(ada.id), { body: { title: "x" }, headers: { "sec-fetch-site": "same-site" } });
      expectError(bare, 403, "FORBIDDEN");
      await expect(prisma.lifeThread.count({ where: { userId: ada.id } })).resolves.toBe(0);
    });
  });

  describe("change feed paging", () => {
    it("moves past a page of hidden changes instead of stalling, and continues with changesCursor", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const reader = await tokenFor(ada.id, ["life:read"]);
      const start = new Date(Date.now() - 1000).toISOString();
      for (let index = 0; index < 55; index += 1) {
        await post("activities", auth, { summary: `Private session ${index}`, occurredAt: "2026-05-12T07:00:00Z", visibility: "private" });
      }
      const visible = await post("activities", auth, { summary: "Open studio night", occurredAt: "2026-05-12T07:00:00Z" });

      const first = await get("context", reader.auth, `/api/life/context?since=${start}&limit=1`);
      expect(first.status, first.text).toBe(200);
      expect(first.body.changesSince).toMatchObject({ hasMore: true, items: [], nextCursor: expect.any(String) });
      const second = await get("context", reader.auth, `/api/life/context?changesCursor=${first.body.changesSince.nextCursor}&limit=1`);
      expect(second.status, second.text).toBe(200);
      expect(second.body.changesSince.hasMore).toBe(false);
      expect(second.body.changesSince.items).toEqual([expect.objectContaining({ entityId: visible.body.activity.id, action: "created" })]);
      // Nothing new: the cursor stays where it is and the feed is empty.
      const third = await get("context", reader.auth, `/api/life/context?changesCursor=${second.body.changesSince.nextCursor}&limit=1`);
      expect(third.body.changesSince).toMatchObject({ hasMore: false, items: [], nextCursor: second.body.changesSince.nextCursor });

      // The person sees all 56 changes across two pages, with no repeats.
      const personFirst = await get("context", auth, `/api/life/context?since=${start}&limit=1`);
      const personSecond = await get("context", auth, `/api/life/context?changesCursor=${personFirst.body.changesSince.nextCursor}&limit=1`);
      const ids = [...personFirst.body.changesSince.items, ...personSecond.body.changesSince.items].map((item: Json) => item.id);
      expect(new Set(ids).size).toBe(56);
      expectError(await get("context", reader.auth, "/api/life/context?changesCursor=not-a-cursor!"), 400, "VALIDATION_ERROR");
    });
  });

  describe("timeline paging", () => {
    it("pages 130 events that share one date without skipping or repeating", async () => {
      const ada = await createTestUser("ada");
      const startDate = new Date("2025-07-04T12:00:00Z");
      await prisma.lifeEvent.createMany({
        data: Array.from({ length: 130 }, (_, index) => ({
          userId: ada.id,
          title: `Market stall ${index}`,
          startDate,
          timeframe: "historical",
          confirmation: "confirmed",
          sourceType: "user",
        })),
      });
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const response: { status: number; body: Json; text: string } = await get(
          "timeline",
          session(ada.id),
          `/api/life/timeline?kind=event&limit=50${cursor ? `&cursor=${cursor}` : ""}`,
        );
        expect(response.status, response.text).toBe(200);
        seen.push(...response.body.items.map((item: Json) => item.id));
        cursor = response.body.nextCursor;
        pages += 1;
      } while (cursor && pages < 10);
      expect(pages).toBe(3);
      expect(seen).toHaveLength(130);
      expect(new Set(seen).size).toBe(130);
    });
  });

  describe("dates in the person's time zone", () => {
    it("reads date-only and offset-less dates in the person's zone and keeps instants as given", async () => {
      const ada = await createTestUser("ada", "America/Los_Angeles");
      const auth = session(ada.id);
      expect((await createOutcomeAs(auth, { occurredAt: "2026-05-11" })).occurredAt).toBe("2026-05-11T19:00:00.000Z");
      expect((await createOutcomeAs(auth, { occurredAt: "2026-05-11T09:00" })).occurredAt).toBe("2026-05-11T16:00:00.000Z");
      expect((await createOutcomeAs(auth, { occurredAt: "2026-05-11T09:00:00Z" })).occurredAt).toBe("2026-05-11T09:00:00.000Z");
      const event = await post("events", auth, { title: "Night market", startDate: "2026-05" });
      expect(event.body.event.startDate).toBe("2026-05-01T19:00:00.000Z");
      // An evening in Los Angeles still counts in that local day's weekly summary.
      const summary = await get("summaries", auth, "/api/life/summaries/weekly?date=2026-05-11", { period: "weekly" });
      expect(summary.body.totals.outcomes.accomplished).toBe(3);
    });
  });

  describe("planned events", () => {
    it("treats a planned event whose date has passed as history everywhere", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const future = new Date(Date.now() + 30 * 86_400_000).toISOString();
      const created = await post("events", auth, { title: "Ceramics fair", startDate: future });
      expect(created.body.event.timeframe).toBe("planned");
      const moved = await patch("event", auth, created.body.event.id, { startDate: "2026-01-10T12:00:00Z" });
      expect(moved.status, moved.text).toBe(200);
      expect(moved.body.event.timeframe).toBe("historical");
      await expect(prisma.lifeEvent.findUniqueOrThrow({ where: { id: created.body.event.id } })).resolves.toMatchObject({ timeframe: "historical" });

      // A plan left behind by time: stored as planned, read as history.
      const stale = await prisma.lifeEvent.create({
        data: { userId: ada.id, title: "Glaze workshop", startDate: new Date(Date.now() - 2 * 86_400_000), timeframe: "planned", confirmation: "confirmed", sourceType: "user" },
      });
      const soon = await post("events", auth, { title: "Kiln delivery", startDate: future });
      expect((await get("event", auth, undefined, { id: stale.id })).body.event.timeframe).toBe("historical");
      const planned = await get("events", auth, "/api/life/events?timeframe=planned");
      expect(planned.body.items.map((item: Json) => item.id)).toEqual([soon.body.event.id]);
      const historical = await get("events", auth, "/api/life/events?timeframe=historical");
      expect(historical.body.items.map((item: Json) => item.id)).toContain(stale.id);

      const context = await get("context", auth, "/api/life/context");
      expect(context.body.futurePlans.events.map((item: Json) => item.id)).toEqual([soon.body.event.id]);
      expect(context.body.historicalFacts.events.map((item: Json) => item.id)).toContain(stale.id);

      const timeline = await get("timeline", auth, "/api/life/timeline?kind=event&includeFuture=true");
      const staleItem = timeline.body.items.find((item: Json) => item.id === stale.id);
      expect(staleItem).toMatchObject({ future: false });
      const summary = await get("summaries", auth, `/api/life/summaries/weekly?date=${stale.startDate.toISOString()}`, { period: "weekly" });
      expect(summary.body.events.happened.map((item: Json) => item.id)).toContain(stale.id);
      expect(summary.body.events.planned.map((item: Json) => item.id)).not.toContain(stale.id);
    });
  });

  describe("large accounts", () => {
    it("streams the same export the web app builds, page by page", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      await createThreadAs(auth, { title: "Throw a teapot" });
      for (let index = 0; index < 5; index += 1) await createOutcomeAs(auth, { title: `Bowl ${index}` });
      const { exportLifeData, exportLifeDataJson } = await import("@/lib/life/data");
      const actor = personActor(ada.id);
      const exportedAt = new Date("2026-12-01T00:00:00Z");
      let text = "";
      for await (const chunk of exportLifeDataJson(actor, { pageSize: 2, exportedAt })) text += chunk;
      expect(text).toBe(JSON.stringify(await exportLifeData(actor, { exportedAt }), null, 2));
      expect(JSON.parse(text).outcomes).toHaveLength(5);

      const response = await get("exportData", auth, "/api/life/export");
      expect(response.status).toBe(200);
      const body = JSON.parse(response.text);
      expect(body).toMatchObject({ format: "throughline-life-export", version: 1 });
      expect(body.outcomes).toHaveLength(5);
      expect(response.text).not.toContain("sourceTokenId");
    });

    it("deletes everything in batches, and a second run finds nothing left", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      for (let index = 0; index < 5; index += 1) await createOutcomeAs(auth, { title: `Bowl ${index}` });
      const { deleteAllLifeData } = await import("@/lib/life/data");
      const actor = personActor(ada.id);
      const first = await deleteAllLifeData(actor, "delete my life data", { batchSize: 2 });
      expect(first.counts).toMatchObject({ outcomes: 5, history: 5 });
      await expect(prisma.lifeOutcome.count({ where: { userId: ada.id } })).resolves.toBe(0);
      await expect(prisma.lifeChange.count({ where: { userId: ada.id } })).resolves.toBe(0);
      const second = await deleteAllLifeData(actor, "delete my life data", { batchSize: 2 });
      expect(Object.values(second.counts).every((count) => count === 0)).toBe(true);
    });

    it("caps each summary list and reports full counts beside it", async () => {
      const ada = await createTestUser("ada");
      const occurredAt = new Date("2026-03-11T12:00:00Z");
      await prisma.lifeOutcome.createMany({
        data: Array.from({ length: 205 }, (_, index) => ({
          userId: ada.id,
          title: `Mug ${index}`,
          occurredAt,
          status: "confirmed",
          category: "creative",
          sourceType: "user",
        })),
      });
      const summary = await get("summaries", session(ada.id), "/api/life/summaries/monthly?date=2026-03-11", { period: "monthly" });
      expect(summary.status, summary.text).toBe(200);
      expect(summary.body.outcomes.accomplished).toHaveLength(200);
      expect(summary.body).toMatchObject({ listLimit: 200, truncated: true, totals: { outcomes: { accomplished: 205 } } });
    });
  });

  describe("settings", () => {
    it("creates settings once under concurrent first reads, with the allocation off and empty", async () => {
      const ada = await createTestUser("ada");
      const responses = await Promise.all(Array.from({ length: 5 }, () => get("settings", session(ada.id))));
      for (const response of responses) expect(response.status, response.text).toBe(200);
      await expect(prisma.lifeSettings.count({ where: { userId: ada.id } })).resolves.toBe(1);
      expect(responses[0].body.settings.aiAllocation).toMatchObject({ enabled: false, production: null, optimization: null, exploration: null });

      expectError(await call("settings", "PATCH", session(ada.id), { body: { allocationEnabled: true } }), 400, "VALIDATION_ERROR");
      expectError(
        await call("settings", "PATCH", session(ada.id), {
          body: { allocationEnabled: true, allocationProduction: 50, allocationOptimization: 30, allocationExploration: 10 },
        }),
        400,
        "VALIDATION_ERROR",
      );
      const ok = await call("settings", "PATCH", session(ada.id), {
        body: { allocationEnabled: true, allocationProduction: 50, allocationOptimization: 30, allocationExploration: 20 },
      });
      expect(ok.status, ok.text).toBe(200);
      expect(ok.body.settings.aiAllocation).toMatchObject({ enabled: true, production: 50, optimization: 30, exploration: 20 });
    });
  });

  describe("agent-created goals and domains", () => {
    it("waits for the person to confirm or dismiss them", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const agent = await tokenFor(ada.id, ["life:write"]);
      const thread = await createThreadAs(auth);
      const goal = await post("threadGoals", agent.auth, { title: "Swim a mile" }, { params: { id: thread.id } });
      expect(goal.status, goal.text).toBe(201);
      expect(goal.body.goal.confirmation).toBe("proposed");
      const domain = await post("domains", agent.auth, { name: "Open water" });
      expect(domain.status, domain.text).toBe(201);
      expect(domain.body.domain.confirmation).toBe("proposed");

      const pending = await get("pending", auth);
      expect(pending.body.counts).toMatchObject({ goals: 1, domains: 1 });
      expect(pending.body.goals.map((item: Json) => item.id)).toEqual([goal.body.goal.id]);
      expect(pending.body.domains.map((item: Json) => item.id)).toEqual([domain.body.domain.id]);
      expectError(await post("resolve", agent.auth, { entityType: "goal", id: goal.body.goal.id, action: "confirm" }), 403, "FORBIDDEN");

      expect((await post("resolve", auth, { entityType: "goal", id: goal.body.goal.id, action: "confirm" })).status).toBe(200);
      expect((await post("resolve", auth, { entityType: "domain", id: domain.body.domain.id, action: "dismiss" })).status).toBe(200);
      await expect(prisma.lifeGoal.findUniqueOrThrow({ where: { id: goal.body.goal.id } })).resolves.toMatchObject({ confirmation: "confirmed" });
      const dismissed = await prisma.lifeDomain.findUniqueOrThrow({ where: { id: domain.body.domain.id } });
      expect(dismissed).toMatchObject({ confirmation: "dismissed" });
      expect(dismissed.archivedAt).not.toBeNull();
      expect((await get("pending", auth)).body.counts).toMatchObject({ goals: 0, domains: 0 });
      // A dismissed domain is gone for the agent.
      const agentDomains = await get("domains", agent.auth);
      expect(agentDomains.body.items.map((item: Json) => item.id)).not.toContain(domain.body.domain.id);
    });

    it("files an agent's 'achieved' as a proposal unless the person allows direct updates", async () => {
      const ada = await createTestUser("ada");
      const auth = session(ada.id);
      const agent = await tokenFor(ada.id, ["life:write"]);
      const thread = await createThreadAs(auth);
      const goal = await post("threadGoals", auth, { title: "Swim 400 m" }, { params: { id: thread.id } });
      const proposed = await patch("goal", agent.auth, goal.body.goal.id, { status: "achieved" });
      expect(proposed.status, proposed.text).toBe(202);
      await expect(prisma.lifeGoal.findUniqueOrThrow({ where: { id: goal.body.goal.id } })).resolves.toMatchObject({ status: "open" });

      await call("settings", "PATCH", auth, { body: { agentsMayDirectlyUpdate: true } });
      const applied = await patch("goal", agent.auth, goal.body.goal.id, { status: "achieved" });
      expect(applied.status, applied.text).toBe(200);
      await expect(prisma.lifeGoal.findUniqueOrThrow({ where: { id: goal.body.goal.id } })).resolves.toMatchObject({ status: "achieved" });
    });
  });

  describe("retry-safe evidence and observations", () => {
    it("replays evidence and goal observations posted twice with one key", async () => {
      const ada = await createTestUser("ada");
      const agent = await tokenFor(ada.id, ["life:write"]);
      const outcome = await createOutcomeAs(agent.auth);
      const headers = { "idempotency-key": "trail-photo" };
      const body = { title: "Summit photo", url: "https://example.test/summit" };
      const first = await post("outcomeEvidence", agent.auth, body, { params: { id: outcome.id }, headers });
      const second = await post("outcomeEvidence", agent.auth, body, { params: { id: outcome.id }, headers });
      expect(first.status, first.text).toBe(201);
      expect(second.status, second.text).toBe(200);
      expect(second.body).toMatchObject({ replayed: true, evidence: { id: first.body.evidence.id } });
      expectError(
        await post("outcomeEvidence", agent.auth, { ...body, title: "Other" }, { params: { id: outcome.id }, headers }),
        409,
        "CONFLICT",
      );
      await expect(prisma.lifeEvidence.count({ where: { userId: ada.id } })).resolves.toBe(1);

      const thread = await createThreadAs(session(ada.id));
      const goal = await post("threadGoals", session(ada.id), { title: "Run 10 km", targetValue: 10, unit: "km" }, { params: { id: thread.id } });
      const observation = { value: 6, note: "Easy pace", idempotencyKey: "run-6" };
      const once = await post("goalObservations", agent.auth, observation, { params: { id: goal.body.goal.id } });
      const twice = await post("goalObservations", agent.auth, observation, { params: { id: goal.body.goal.id } });
      expect(once.status, once.text).toBe(201);
      expect(twice.status, twice.text).toBe(200);
      expect(twice.body.replayed).toBe(true);
      await expect(prisma.lifeGoalObservation.count({ where: { goalId: goal.body.goal.id } })).resolves.toBe(1);
    });
  });
});
