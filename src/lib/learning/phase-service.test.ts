import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  curriculum: { findFirst: vi.fn() },
  phase: { create: vi.fn(), delete: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { createPhase, deletePhase, updatePhase } from "@/lib/learning/phase-service";

describe("phase service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a phase only for an owned curriculum and appends phase number", async () => {
    prismaMock.curriculum.findFirst.mockResolvedValue({ id: 1, userId: "user-1" });
    prismaMock.phase.findFirst.mockResolvedValue({ phaseNumber: 2 });
    prismaMock.phase.create.mockResolvedValue({ id: 3, phaseNumber: 3 });

    await expect(createPhase("user-1", 1, { name: "Polish" })).resolves.toEqual({ id: 3, phaseNumber: 3 });

    expect(prismaMock.curriculum.findFirst).toHaveBeenCalledWith({ where: { id: 1, userId: "user-1" } });
    expect(prismaMock.phase.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        curriculumId: 1,
        name: "Polish",
        phaseNumber: 3,
        status: "not_started",
        description: "",
      }),
    });
  });

  it("updates and deletes only owned phases", async () => {
    prismaMock.phase.findFirst.mockResolvedValue({ id: 3, curriculum: { userId: "user-1" } });
    prismaMock.phase.update.mockResolvedValue({ id: 3, status: "complete" });
    prismaMock.phase.delete.mockResolvedValue({ id: 3 });

    await expect(updatePhase("user-1", 3, { status: "complete" })).resolves.toEqual({ id: 3, status: "complete" });
    await expect(deletePhase("user-1", 3)).resolves.toEqual({ ok: true });

    expect(prismaMock.phase.findFirst).toHaveBeenCalledWith({
      where: { id: 3, curriculum: { userId: "user-1" } },
      include: { curriculum: true },
    });
  });
});

