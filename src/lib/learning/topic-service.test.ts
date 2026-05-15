import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const prismaMock = vi.hoisted(() => ({
  curriculum: { findFirst: vi.fn() },
  phase: { findFirst: vi.fn(), update: vi.fn() },
  topic: { create: vi.fn(), delete: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { createTopic, deleteTopic, setTopicComplete, updateTopic } from "@/lib/learning/topic-service";

describe("topic service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a topic only after verifying phase ownership and appends sort order", async () => {
    prismaMock.phase.findFirst.mockResolvedValue({ id: 10, curriculum: { userId: "user-1" } });
    prismaMock.topic.findFirst.mockResolvedValue({ sortOrder: 2 });
    prismaMock.topic.create.mockResolvedValue({ id: 99, name: "Install Godot" });

    await expect(createTopic("user-1", 10, { name: "Install Godot" })).resolves.toEqual({ id: 99, name: "Install Godot" });

    expect(prismaMock.phase.findFirst).toHaveBeenCalledWith({
      where: { id: 10, curriculum: { userId: "user-1" } },
      include: { curriculum: true },
    });
    expect(prismaMock.topic.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ phaseId: 10, name: "Install Godot", sortOrder: 3, completed: false }),
    });
  });

  it("returns 404 when creating a topic for a phase not owned by the user", async () => {
    prismaMock.phase.findFirst.mockResolvedValue(null);

    await expect(createTopic("user-1", 10, { name: "Install Godot" })).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    } satisfies Partial<ApiError>);
  });

  it("marks the phase complete when completing the last incomplete topic", async () => {
    const existing = {
      id: 5,
      phaseId: 10,
      phase: { id: 10, status: "in_progress", curriculum: { id: 1, userId: "user-1" } },
    };
    prismaMock.topic.findFirst.mockResolvedValue(existing);
    prismaMock.topic.update.mockResolvedValue({ id: 5, completed: true });
    prismaMock.topic.findMany.mockResolvedValue([{ completed: true }, { completed: true }]);
    prismaMock.phase.update.mockResolvedValue({ id: 10, status: "complete", curriculum: { id: 1 } });

    await expect(setTopicComplete("user-1", 5, { completed: true })).resolves.toEqual({
      topic: { id: 5, completed: true },
      phase: { id: 10, status: "complete", curriculum: { id: 1 } },
    });

    expect(prismaMock.phase.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { status: "complete" },
      include: { curriculum: true },
    });
  });

  it("moves a completed phase back to in_progress when a topic is unchecked", async () => {
    const existing = {
      id: 5,
      phaseId: 10,
      phase: { id: 10, status: "complete", curriculum: { id: 1, userId: "user-1" } },
    };
    prismaMock.topic.findFirst.mockResolvedValue(existing);
    prismaMock.topic.update.mockResolvedValue({ id: 5, completed: false });
    prismaMock.topic.findMany.mockResolvedValue([{ completed: false }, { completed: true }]);
    prismaMock.phase.update.mockResolvedValue({ id: 10, status: "in_progress", curriculum: { id: 1 } });

    await setTopicComplete("user-1", 5, { completed: false });

    expect(prismaMock.phase.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { status: "in_progress" },
      include: { curriculum: true },
    });
  });

  it("updates and deletes only owned topics", async () => {
    prismaMock.topic.findFirst.mockResolvedValue({
      id: 5,
      phaseId: 10,
      phase: { id: 10, curriculum: { id: 1, userId: "user-1" } },
    });
    prismaMock.topic.update.mockResolvedValue({ id: 5, name: "Updated" });
    prismaMock.topic.delete.mockResolvedValue({ id: 5 });

    await expect(updateTopic("user-1", 5, { name: "Updated" })).resolves.toEqual({ id: 5, name: "Updated" });
    await expect(deleteTopic("user-1", 5)).resolves.toEqual({ ok: true });

    expect(prismaMock.topic.findFirst).toHaveBeenCalledWith({
      where: { id: 5, phase: { curriculum: { userId: "user-1" } } },
      include: { phase: { include: { curriculum: true } } },
    });
  });
});

