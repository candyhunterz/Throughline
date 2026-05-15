import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  curriculum: { findMany: vi.fn() },
  timeLog: { findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { getWeeklySummary } from "@/lib/learning/weekly-summary-service";

describe("weekly summary service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 15, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("groups weekly logs by curriculum and reports stale active curriculums", async () => {
    prismaMock.timeLog.findMany.mockResolvedValue([
      {
        id: 1,
        curriculumId: 10,
        phaseId: 20,
        date: new Date(2026, 4, 13, 9),
        minutes: 45,
        description: "Movement",
        curriculum: { id: 10, name: "Godot Sprint" },
        phase: { id: 20, name: "Basics" },
      },
      {
        id: 2,
        curriculumId: 10,
        phaseId: null,
        date: new Date(2026, 4, 14, 9),
        minutes: 15,
        description: null,
        curriculum: { id: 10, name: "Godot Sprint" },
        phase: null,
      },
    ]);
    prismaMock.curriculum.findMany.mockResolvedValue([
      {
        id: 10,
        name: "Godot Sprint",
        status: "active",
        weeklyHourGoal: 2,
        updatedAt: new Date(),
        timeLogs: [{ date: new Date(2026, 4, 14, 9) }],
      },
      {
        id: 11,
        name: "French",
        status: "active",
        weeklyHourGoal: null,
        updatedAt: new Date(),
        timeLogs: [],
      },
    ]);

    const summary = await getWeeklySummary("user-1", new Date(2026, 4, 13));

    expect(prismaMock.timeLog.findMany).toHaveBeenCalledWith({
      where: {
        curriculum: { userId: "user-1" },
        date: { gte: expect.any(Date), lt: expect.any(Date) },
      },
      include: { curriculum: true, phase: true },
      orderBy: { date: "desc" },
    });
    expect(summary.totalMinutes).toBe(60);
    expect(summary.totalHours).toBe(1);
    expect(summary.byCurriculum).toEqual([
      {
        curriculumId: 10,
        name: "Godot Sprint",
        status: "active",
        weeklyHourGoal: 2,
        minutesLogged: 60,
        hoursLogged: 1,
        goalProgressPercent: 50,
        logs: [
          {
            id: 1,
            date: new Date(2026, 4, 13, 9),
            minutes: 45,
            description: "Movement",
            phaseId: 20,
            phaseName: "Basics",
          },
          {
            id: 2,
            date: new Date(2026, 4, 14, 9),
            minutes: 15,
            description: null,
            phaseId: null,
            phaseName: null,
          },
        ],
      },
      {
        curriculumId: 11,
        name: "French",
        status: "active",
        weeklyHourGoal: null,
        minutesLogged: 0,
        hoursLogged: 0,
        goalProgressPercent: null,
        logs: [],
      },
    ]);
    expect(summary.staleCurriculums).toEqual([
      {
        id: 11,
        name: "French",
        status: "active",
        lastTouchedAt: null,
        daysSinceLastLog: null,
      },
    ]);
  });
});
