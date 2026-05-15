import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  curriculum: { findFirst: vi.fn() },
  phase: { findFirst: vi.fn(), update: vi.fn() },
  timeLog: { create: vi.fn(), delete: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { createTimeLog, deleteTimeLog, listTimeLogs } from "@/lib/learning/time-log-service";

describe("time log service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a time log and starts a not-started phase", async () => {
    const now = "2026-05-14T12:00:00.000Z";
    prismaMock.curriculum.findFirst.mockResolvedValue({ id: 1, userId: "user-1" });
    prismaMock.phase.findFirst.mockResolvedValue({ id: 2, curriculumId: 1, status: "not_started" });
    prismaMock.timeLog.create.mockResolvedValue({ id: 3, minutes: 45 });

    await expect(
      createTimeLog("user-1", {
        curriculumId: 1,
        phaseId: 2,
        date: now,
        minutes: 45,
        description: "Built a scene",
      }),
    ).resolves.toEqual({ id: 3, minutes: 45 });

    expect(prismaMock.phase.findFirst).toHaveBeenCalledWith({ where: { id: 2, curriculumId: 1 } });
    expect(prismaMock.phase.update).toHaveBeenCalledWith({ where: { id: 2 }, data: { status: "in_progress" } });
  });

  it("rejects a phase that does not belong to the requested curriculum", async () => {
    prismaMock.curriculum.findFirst.mockResolvedValue({ id: 1, userId: "user-1" });
    prismaMock.phase.findFirst.mockResolvedValue(null);

    await expect(createTimeLog("user-1", { curriculumId: 1, phaseId: 999, minutes: 30 })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      status: 400,
    });
    expect(prismaMock.timeLog.create).not.toHaveBeenCalled();
  });

  it("lists logs only through owned curriculums and supplied filters", async () => {
    prismaMock.curriculum.findFirst.mockResolvedValue({ id: 1, userId: "user-1" });
    prismaMock.timeLog.findMany.mockResolvedValue([{ id: 1 }]);

    await expect(
      listTimeLogs("user-1", {
        curriculumId: 1,
        from: new Date("2026-05-01T00:00:00Z"),
        to: new Date("2026-05-31T00:00:00Z"),
      }),
    ).resolves.toEqual([{ id: 1 }]);

    expect(prismaMock.timeLog.findMany).toHaveBeenCalledWith({
      where: {
        curriculum: { userId: "user-1" },
        curriculumId: 1,
        date: {
          gte: new Date("2026-05-01T00:00:00Z"),
          lte: new Date("2026-05-31T00:00:00Z"),
        },
      },
      orderBy: { date: "desc" },
    });
  });

  it("deletes only owned time logs", async () => {
    prismaMock.timeLog.findFirst.mockResolvedValue({ id: 7, curriculum: { userId: "user-1" }, phase: null });
    prismaMock.timeLog.delete.mockResolvedValue({ id: 7 });

    await expect(deleteTimeLog("user-1", 7)).resolves.toEqual({ ok: true });
    expect(prismaMock.timeLog.findFirst).toHaveBeenCalledWith({
      where: { id: 7, curriculum: { userId: "user-1" } },
      include: { curriculum: true, phase: true },
    });
  });
});

