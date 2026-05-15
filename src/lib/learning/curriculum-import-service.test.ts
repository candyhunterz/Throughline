import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const tx = {
    agentRequest: { create: vi.fn(), update: vi.fn() },
    curriculum: { create: vi.fn(), findUniqueOrThrow: vi.fn() },
    phase: { create: vi.fn() },
    topic: { create: vi.fn() },
  };
  return {
    tx,
    prisma: {
      $transaction: vi.fn(),
      agentRequest: { findUnique: vi.fn() },
      curriculum: { findFirst: vi.fn() },
    },
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: mocks.prisma,
}));

import { curriculumImportIdempotency, importCurriculum } from "@/lib/learning/curriculum-import-service";

describe("curriculum import service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prisma.agentRequest.findUnique.mockResolvedValue(null);
    mocks.prisma.$transaction.mockImplementation(async (callback) => callback(mocks.tx));
  });

  it("creates curriculum, phases, and topics in one transaction with default ordering", async () => {
    mocks.tx.agentRequest.create.mockResolvedValue({ id: "request-1" });
    mocks.tx.curriculum.create.mockResolvedValue({ id: 10 });
    mocks.tx.phase.create.mockResolvedValueOnce({ id: 20 }).mockResolvedValueOnce({ id: 21 });
    mocks.tx.topic.create.mockResolvedValue({});
    mocks.tx.curriculum.findUniqueOrThrow.mockResolvedValue({ id: 10, phases: [] });

    await expect(
      importCurriculum("user-1", {
        idempotencyKey: "godot-import-1",
        curriculum: { name: "Make a Tiny 2D Game in Godot", weeklyHourGoal: 3 },
        phases: [
          {
            name: "Godot Basics",
            topics: [{ name: "Install Godot" }, { name: "Implement movement", sortOrder: 8 }],
          },
          {
            name: "Core Gameplay",
            phaseNumber: 5,
            topics: [{ name: "Add collectibles" }],
          },
        ],
      }),
    ).resolves.toEqual({ id: 10, phases: [] });

    expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mocks.tx.agentRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        endpoint: "/api/agent/curriculums/import",
        idempotencyKey: "godot-import-1",
        resourceType: "curriculum",
        requestHash: expect.any(String),
      }),
    });
    expect(mocks.tx.curriculum.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        name: "Make a Tiny 2D Game in Godot",
        color: "#3b82f6",
        status: "active",
      }),
    });
    expect(mocks.tx.phase.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({ curriculumId: 10, name: "Godot Basics", phaseNumber: 1 }),
    });
    expect(mocks.tx.phase.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({ curriculumId: 10, name: "Core Gameplay", phaseNumber: 5 }),
    });
    expect(mocks.tx.topic.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({ phaseId: 20, name: "Install Godot", sortOrder: 1 }),
    });
    expect(mocks.tx.topic.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({ phaseId: 20, name: "Implement movement", sortOrder: 8 }),
    });
    expect(mocks.tx.topic.create).toHaveBeenNthCalledWith(3, {
      data: expect.objectContaining({ phaseId: 21, name: "Add collectibles", sortOrder: 1 }),
    });
    expect(mocks.tx.agentRequest.update).toHaveBeenCalledWith({
      where: { id: expect.anything() },
      data: { resourceId: 10 },
    });
  });

  it("does not create an idempotency record when the key is omitted", async () => {
    mocks.tx.curriculum.create.mockResolvedValue({ id: 10 });
    mocks.tx.curriculum.findUniqueOrThrow.mockResolvedValue({ id: 10, phases: [] });

    await importCurriculum("user-1", {
      curriculum: { name: "No Key" },
      phases: [],
    });

    expect(mocks.tx.agentRequest.create).not.toHaveBeenCalled();
  });

  it("returns the original curriculum when the same user retries the same idempotency key and payload", async () => {
    mocks.prisma.agentRequest.findUnique.mockResolvedValue({
      id: "request-1",
      userId: "user-1",
      endpoint: "/api/agent/curriculums/import",
      idempotencyKey: "retry-key",
      requestHash: "placeholder",
      resourceId: 42,
    });
    const payload = {
      idempotencyKey: "retry-key",
      curriculum: { name: "Retry Me" },
      phases: [],
    };
    const expectedHash = curriculumImportIdempotency.requestHash(payload);
    mocks.prisma.agentRequest.findUnique.mockResolvedValue({
      id: "request-1",
      userId: "user-1",
      endpoint: "/api/agent/curriculums/import",
      idempotencyKey: "retry-key",
      requestHash: expectedHash,
      resourceId: 42,
    });
    mocks.prisma.curriculum.findFirst.mockResolvedValue({ id: 42, phases: [] });

    await expect(importCurriculum("user-1", payload)).resolves.toEqual({ id: 42, phases: [] });

    expect(mocks.prisma.curriculum.findFirst).toHaveBeenCalledWith({
      where: { id: 42, userId: "user-1" },
      include: {
        phases: {
          orderBy: { phaseNumber: "asc" },
          include: { topics: { orderBy: { sortOrder: "asc" } } },
        },
      },
    });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects the same idempotency key with a different request body", async () => {
    mocks.prisma.agentRequest.findUnique.mockResolvedValue({
      id: "request-1",
      userId: "user-1",
      endpoint: "/api/agent/curriculums/import",
      idempotencyKey: "retry-key",
      requestHash: "different-hash",
      resourceId: 42,
    });

    await expect(
      importCurriculum("user-1", {
        idempotencyKey: "retry-key",
        curriculum: { name: "Different" },
        phases: [],
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      status: 409,
    });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("scopes idempotency replay by user", async () => {
    mocks.prisma.agentRequest.findUnique.mockResolvedValue(null);
    mocks.tx.agentRequest.create.mockResolvedValue({ id: "request-2" });
    mocks.tx.curriculum.create.mockResolvedValue({ id: 11 });
    mocks.tx.curriculum.findUniqueOrThrow.mockResolvedValue({ id: 11, phases: [] });

    await importCurriculum("user-2", {
      idempotencyKey: "same-key-other-user",
      curriculum: { name: "Other User Curriculum" },
      phases: [],
    });

    expect(mocks.prisma.agentRequest.findUnique).toHaveBeenCalledWith({
      where: {
        userId_endpoint_idempotencyKey: {
          userId: "user-2",
          endpoint: "/api/agent/curriculums/import",
          idempotencyKey: "same-key-other-user",
        },
      },
    });
    expect(mocks.tx.curriculum.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "user-2", name: "Other User Curriculum" }),
    });
  });
});
