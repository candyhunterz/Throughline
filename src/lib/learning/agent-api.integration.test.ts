import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const describeWithDb = hasTestDatabase ? describe.sequential : describe.skip;

type PrismaModule = typeof import("@/lib/prisma");
type CurriculumImportModule = typeof import("@/lib/learning/curriculum-import-service");
type TopicModule = typeof import("@/lib/learning/topic-service");
type TimeLogModule = typeof import("@/lib/learning/time-log-service");
type WeeklySummaryModule = typeof import("@/lib/learning/weekly-summary-service");
type AgentContextModule = typeof import("@/lib/learning/agent-context-service");
type ApiTokenModule = typeof import("@/lib/learning/api-token-service");
type ApiAuthModule = typeof import("@/lib/api/auth");
type OwnershipModule = typeof import("@/lib/learning/ownership");

describeWithDb("Hermes-critical Agent API integration paths", () => {
  let prisma: PrismaModule["prisma"];
  let importCurriculum: CurriculumImportModule["importCurriculum"];
  let setTopicComplete: TopicModule["setTopicComplete"];
  let createTimeLog: TimeLogModule["createTimeLog"];
  let getWeeklySummary: WeeklySummaryModule["getWeeklySummary"];
  let getAgentContext: AgentContextModule["getAgentContext"];
  let createApiToken: ApiTokenModule["createApiToken"];
  let revokeApiToken: ApiTokenModule["revokeApiToken"];
  let requireUser: ApiAuthModule["requireUser"];
  let getCurriculumForUser: OwnershipModule["getCurriculumForUser"];

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.AUTH_SECRET ??= "integration-test-secret";

    execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
      stdio: "pipe",
    });

    vi.resetModules();

    ({ prisma } = await import("@/lib/prisma"));
    ({ importCurriculum } = await import("@/lib/learning/curriculum-import-service"));
    ({ setTopicComplete } = await import("@/lib/learning/topic-service"));
    ({ createTimeLog } = await import("@/lib/learning/time-log-service"));
    ({ getWeeklySummary } = await import("@/lib/learning/weekly-summary-service"));
    ({ getAgentContext } = await import("@/lib/learning/agent-context-service"));
    ({ createApiToken, revokeApiToken } = await import("@/lib/learning/api-token-service"));
    ({ requireUser } = await import("@/lib/api/auth"));
    ({ getCurriculumForUser } = await import("@/lib/learning/ownership"));
  }, 60_000);

  beforeEach(async () => {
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
      where: { email: { endsWith: "@throughline.integration.test" } },
    });
  }

  async function createTestUser(label: string) {
    return prisma.user.create({
      data: {
        email: `integration+${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@throughline.integration.test`,
        name: `Integration ${label}`,
      },
    });
  }

  function bearerRequest(token: string) {
    return new Request("http://localhost/api/agent/context", {
      headers: { authorization: `Bearer ${token}` },
    });
  }

  it("rolls back nested import writes when insertion fails", async () => {
    const user = await createTestUser("rollback");

    await expect(
      importCurriculum(user.id, {
        idempotencyKey: "rollback-key",
        curriculum: { name: null },
        phases: [],
      } as never),
    ).rejects.toBeTruthy();

    await expect(prisma.curriculum.count({ where: { userId: user.id } })).resolves.toBe(0);
    await expect(
      prisma.agentRequest.count({
        where: { userId: user.id, endpoint: "/api/agent/curriculums/import", idempotencyKey: "rollback-key" },
      }),
    ).resolves.toBe(0);
  });

  it("replays idempotent imports without creating duplicate curriculums", async () => {
    const user = await createTestUser("idempotency");
    const payload = {
      idempotencyKey: "godot-idempotent",
      curriculum: { name: "Make a Tiny 2D Game in Godot" },
      phases: [{ name: "Godot Basics", topics: [{ name: "Install Godot" }] }],
    };

    const first = await importCurriculum(user.id, payload);
    const second = await importCurriculum(user.id, payload);

    expect(second.id).toBe(first.id);
    await expect(prisma.curriculum.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it("enforces ownership isolation across users", async () => {
    const owner = await createTestUser("owner");
    const other = await createTestUser("other");
    const curriculum = await importCurriculum(owner.id, {
      curriculum: { name: "Owned Curriculum" },
      phases: [],
    });

    await expect(getCurriculumForUser(curriculum.id, owner.id)).resolves.toMatchObject({ id: curriculum.id });
    await expect(getCurriculumForUser(curriculum.id, other.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  });

  it("authenticates bearer tokens against the real database and enforces scopes", async () => {
    const user = await createTestUser("token");
    const { apiToken, token } = await createApiToken(user.id, {
      label: "Hermes integration",
      scopes: ["learning:read"],
    });

    await expect(requireUser(bearerRequest(token), "learning:read")).resolves.toMatchObject({
      id: user.id,
      authType: "token",
      scopes: ["learning:read"],
    });
    await expect(requireUser(bearerRequest(token), "learning:write")).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });

    const usedToken = await prisma.apiToken.findUniqueOrThrow({ where: { id: apiToken.id } });
    expect(usedToken.lastUsedAt).toBeInstanceOf(Date);

    await revokeApiToken(user.id, apiToken.id);
    await expect(requireUser(bearerRequest(token), "learning:read")).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      status: 401,
    });
  });

  it("updates phase status when topics are completed and unchecked", async () => {
    const user = await createTestUser("topic");
    const curriculum = await importCurriculum(user.id, {
      curriculum: { name: "Topic Completion" },
      phases: [
        {
          name: "Phase 1",
          topics: [{ name: "Topic A" }, { name: "Topic B" }],
        },
      ],
    });
    const phase = curriculum.phases[0];
    const [topicA, topicB] = phase.topics;

    await setTopicComplete(user.id, topicA.id, { completed: true });
    await expect(prisma.phase.findUniqueOrThrow({ where: { id: phase.id } })).resolves.toMatchObject({
      status: "not_started",
    });

    await setTopicComplete(user.id, topicB.id, { completed: true });
    await expect(prisma.phase.findUniqueOrThrow({ where: { id: phase.id } })).resolves.toMatchObject({
      status: "complete",
    });

    await setTopicComplete(user.id, topicB.id, { completed: false });
    await expect(prisma.phase.findUniqueOrThrow({ where: { id: phase.id } })).resolves.toMatchObject({
      status: "in_progress",
    });
  });

  it("validates time log phase/curriculum ownership and starts valid phases", async () => {
    const user = await createTestUser("timelog");
    const first = await importCurriculum(user.id, {
      curriculum: { name: "First" },
      phases: [{ name: "First Phase" }],
    });
    const second = await importCurriculum(user.id, {
      curriculum: { name: "Second" },
      phases: [{ name: "Second Phase" }],
    });

    await expect(
      createTimeLog(user.id, {
        curriculumId: first.id,
        phaseId: second.phases[0].id,
        minutes: 30,
      }),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      status: 400,
    });
    await expect(prisma.timeLog.count({ where: { curriculumId: first.id } })).resolves.toBe(0);

    await createTimeLog(user.id, {
      curriculumId: first.id,
      phaseId: first.phases[0].id,
      date: new Date(2026, 4, 13, 10).toISOString(),
      minutes: 45,
      description: "Valid session",
    });

    await expect(prisma.timeLog.count({ where: { curriculumId: first.id } })).resolves.toBe(1);
    await expect(prisma.phase.findUniqueOrThrow({ where: { id: first.phases[0].id } })).resolves.toMatchObject({
      status: "in_progress",
    });
  });

  it("uses a Monday-start weekly summary date window", async () => {
    const user = await createTestUser("summary");
    const curriculum = await importCurriculum(user.id, {
      curriculum: { name: "Weekly Summary", weeklyHourGoal: 2 },
      phases: [{ name: "Phase 1" }],
    });

    await createTimeLog(user.id, {
      curriculumId: curriculum.id,
      phaseId: curriculum.phases[0].id,
      date: new Date(2026, 4, 11, 9).toISOString(),
      minutes: 30,
    });
    await createTimeLog(user.id, {
      curriculumId: curriculum.id,
      date: new Date(2026, 4, 17, 9).toISOString(),
      minutes: 45,
    });
    await createTimeLog(user.id, {
      curriculumId: curriculum.id,
      date: new Date(2026, 4, 18, 9).toISOString(),
      minutes: 120,
    });

    const summary = await getWeeklySummary(user.id, new Date(2026, 4, 13));

    expect(summary.totalMinutes).toBe(75);
    expect(summary.weekStart.getDay()).toBe(1);
    expect(summary.weekEnd.getTime()).toBeGreaterThan(summary.weekStart.getTime());
    expect(summary.byCurriculum[0]).toMatchObject({
      curriculumId: curriculum.id,
      minutesLogged: 75,
      goalProgressPercent: 63,
    });
  });

  it("returns a compact agent context snapshot", async () => {
    const user = await createTestUser("context");
    const active = await importCurriculum(user.id, {
      curriculum: { name: "Active Context", status: "active", weeklyHourGoal: 3 },
      phases: [
        {
          name: "Current Phase",
          status: "in_progress",
          checkpoint: "Ship a small prototype",
          topics: [
            { name: "Done Topic", completed: true },
            { name: "Next Topic", completed: false, estimatedHours: 1 },
            { name: "Later Topic", completed: false, estimatedHours: 2 },
          ],
        },
      ],
    });
    await importCurriculum(user.id, {
      curriculum: { name: "Paused Context", status: "paused" },
      phases: [],
    });
    await createTimeLog(user.id, {
      curriculumId: active.id,
      phaseId: active.phases[0].id,
      date: new Date().toISOString(),
      minutes: 60,
      description: "Worked on context",
    });

    const context = await getAgentContext({
      id: user.id,
      name: user.name,
      email: user.email,
      authType: "token",
      scopes: ["learning:read"],
    });

    expect(context.activeCurriculums).toHaveLength(1);
    expect(context.pausedCurriculums).toHaveLength(1);
    expect(context.activeCurriculums[0]).toMatchObject({
      id: active.id,
      progress: { topicCount: 3, completedTopicCount: 1, percent: 33 },
      currentPhase: { name: "Current Phase", checkpoint: "Ship a small prototype" },
      nextTopics: [
        { name: "Next Topic", phaseName: "Current Phase" },
        { name: "Later Topic", phaseName: "Current Phase" },
      ],
      recentLogs: [{ minutes: 60, description: "Worked on context" }],
    });
    expect(context.summary.totalActiveCurriculums).toBe(1);
    expect(context.summary.totalPausedCurriculums).toBe(1);
  });
});

