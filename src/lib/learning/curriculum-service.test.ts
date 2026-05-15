import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  curriculum: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { archiveCurriculum, calculateStats, createCurriculum, listCurriculums, updateCurriculum } from "@/lib/learning/curriculum-service";

describe("calculateStats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calculates progress from topics when topics exist", () => {
    const stats = calculateStats({
      phases: [
        {
          status: "complete",
          estimatedHours: 2,
          topics: [
            { completed: true, estimatedHours: 1 },
            { completed: false, estimatedHours: 2 },
          ],
        },
        {
          status: "in_progress",
          estimatedHours: 3,
          topics: [{ completed: true, estimatedHours: 1 }],
        },
      ],
      timeLogs: [{ minutes: 45 }, { minutes: 75 }],
    });

    expect(stats).toEqual({
      phaseCount: 2,
      completedPhaseCount: 1,
      topicCount: 3,
      completedTopicCount: 2,
      totalLoggedMinutes: 120,
      totalLoggedHours: 2,
      estimatedHours: 5,
      progressPercent: 67,
    });
  });

  it("falls back to phase progress when no topics exist", () => {
    const stats = calculateStats({
      phases: [
        { status: "complete", estimatedHours: 0, topics: [] },
        { status: "not_started", estimatedHours: 0, topics: [] },
      ],
      timeLogs: [],
    });

    expect(stats.progressPercent).toBe(50);
    expect(stats.estimatedHours).toBeNull();
  });

  it("returns zero progress for empty curriculums", () => {
    const stats = calculateStats({ phases: [], timeLogs: [] });

    expect(stats.progressPercent).toBe(0);
    expect(stats.totalLoggedHours).toBe(0);
  });

  it("creates curriculums with API defaults", async () => {
    prismaMock.curriculum.create.mockResolvedValue({ id: 1, name: "Godot Sprint" });

    await expect(createCurriculum("user-1", { name: "Godot Sprint" })).resolves.toEqual({ id: 1, name: "Godot Sprint" });

    expect(prismaMock.curriculum.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        name: "Godot Sprint",
        color: "#3b82f6",
        status: "active",
        startDate: null,
        weeklyHourGoal: null,
        budget: null,
      }),
    });
  });

  it("lists curriculums sorted by status and updated time with stats", async () => {
    const old = new Date("2026-05-01T00:00:00Z");
    const recent = new Date("2026-05-10T00:00:00Z");
    prismaMock.curriculum.findMany.mockResolvedValue([
      { id: 2, status: "paused", updatedAt: recent, phases: [], timeLogs: [] },
      { id: 3, status: "active", updatedAt: old, phases: [], timeLogs: [] },
      { id: 1, status: "active", updatedAt: recent, phases: [], timeLogs: [] },
    ]);

    const curriculums = await listCurriculums("user-1");

    expect(curriculums.map((curriculum) => curriculum.id)).toEqual([1, 3, 2]);
    expect(curriculums[0].stats.progressPercent).toBe(0);
  });

  it("updates and archives only owned curriculums", async () => {
    prismaMock.curriculum.findFirst.mockResolvedValue({ id: 1, userId: "user-1" });
    prismaMock.curriculum.update.mockResolvedValueOnce({ id: 1, status: "paused" }).mockResolvedValueOnce({ id: 1, status: "archived" });

    await expect(updateCurriculum("user-1", 1, { status: "paused" })).resolves.toEqual({ id: 1, status: "paused" });
    await expect(archiveCurriculum("user-1", 1)).resolves.toEqual({ ok: true, curriculum: { id: 1, status: "archived" } });

    expect(prismaMock.curriculum.findFirst).toHaveBeenCalledWith({ where: { id: 1, userId: "user-1" } });
    expect(prismaMock.curriculum.update).toHaveBeenLastCalledWith({
      where: { id: 1 },
      data: { status: "archived" },
    });
  });
});
