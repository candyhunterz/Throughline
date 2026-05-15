import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  curriculum: { findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { getAgentContext } from "@/lib/learning/agent-context-service";

describe("agent context service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 15, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns compact active and paused curriculum state for agents", async () => {
    prismaMock.curriculum.findMany.mockResolvedValue([
      {
        id: 1,
        name: "Godot Sprint",
        description: "Ship a tiny game",
        status: "active",
        weeklyHourGoal: 3,
        updatedAt: new Date(),
        phases: [
          {
            id: 11,
            name: "Basics",
            phaseNumber: 1,
            checkpoint: "Move a player",
            status: "in_progress",
            estimatedHours: 2,
            topics: [
              { id: 101, name: "Install Godot", completed: true, estimatedHours: 0.5, resourceUrl: null, sortOrder: 1 },
              { id: 102, name: "Player movement", completed: false, estimatedHours: 1.5, resourceUrl: "https://godotengine.org", sortOrder: 2 },
            ],
          },
          {
            id: 12,
            name: "Polish",
            phaseNumber: 2,
            checkpoint: null,
            status: "not_started",
            estimatedHours: 1,
            topics: [{ id: 103, name: "Export build", completed: false, estimatedHours: 1, resourceUrl: null, sortOrder: 1 }],
          },
        ],
        timeLogs: [
          { id: 201, date: new Date(2026, 4, 14, 10), minutes: 60, description: "Movement" },
          { id: 202, date: new Date(2026, 4, 8, 10), minutes: 30, description: "Install" },
        ],
      },
      {
        id: 2,
        name: "French",
        description: null,
        status: "paused",
        weeklyHourGoal: null,
        updatedAt: new Date(),
        phases: [],
        timeLogs: [],
      },
    ]);

    const context = await getAgentContext({
      id: "user-1",
      name: "N",
      email: "n@example.com",
      authType: "token",
      scopes: ["learning:read"],
    });

    expect(context.user.id).toBe("user-1");
    expect(context.activeCurriculums).toHaveLength(1);
    expect(context.activeCurriculums[0]).toMatchObject({
      id: 1,
      hoursLoggedThisWeek: 1,
      hoursLoggedTotal: 1.5,
      progress: { topicCount: 3, completedTopicCount: 1, percent: 33 },
      currentPhase: { id: 11, name: "Basics" },
      nextTopics: [
        { id: 102, phaseId: 11, phaseName: "Basics" },
        { id: 103, phaseId: 12, phaseName: "Polish" },
      ],
      staleness: { daysSinceLastLog: 1, isStale: false },
    });
    expect(context.pausedCurriculums).toHaveLength(1);
    expect(context.summary).toMatchObject({
      totalActiveCurriculums: 1,
      totalPausedCurriculums: 1,
      totalMinutesLoggedThisWeek: 60,
      staleCurriculumCount: 0,
    });
  });

  it("marks active curriculums stale when they have no recent logs", async () => {
    prismaMock.curriculum.findMany.mockResolvedValue([
      {
        id: 1,
        name: "Stale",
        description: null,
        status: "active",
        weeklyHourGoal: null,
        updatedAt: new Date(),
        phases: [],
        timeLogs: [],
      },
    ]);

    const context = await getAgentContext({
      id: "user-1",
      name: null,
      email: null,
      authType: "token",
      scopes: ["learning:read"],
    });

    expect(context.activeCurriculums[0].staleness).toEqual({
      lastTouchedAt: null,
      daysSinceLastLog: null,
      isStale: true,
    });
    expect(context.summary.staleCurriculumCount).toBe(1);
  });
});
