import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  note: { create: vi.fn(), delete: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  phase: { findFirst: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { createNote, deleteNote, listNotes, updateNote } from "@/lib/learning/note-service";

describe("note service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates and lists notes only after phase ownership is verified", async () => {
    prismaMock.phase.findFirst.mockResolvedValue({ id: 4, curriculum: { userId: "user-1" } });
    prismaMock.note.create.mockResolvedValue({ id: 5, content: "Remember nodes" });
    prismaMock.note.findMany.mockResolvedValue([{ id: 5, content: "Remember nodes" }]);

    await expect(createNote("user-1", 4, { content: "Remember nodes" })).resolves.toEqual({ id: 5, content: "Remember nodes" });
    await expect(listNotes("user-1", 4)).resolves.toEqual([{ id: 5, content: "Remember nodes" }]);

    expect(prismaMock.phase.findFirst).toHaveBeenCalledWith({
      where: { id: 4, curriculum: { userId: "user-1" } },
      include: { curriculum: true },
    });
  });

  it("updates and deletes only owned notes", async () => {
    prismaMock.note.findFirst.mockResolvedValue({ id: 5, phase: { curriculum: { userId: "user-1" } } });
    prismaMock.note.update.mockResolvedValue({ id: 5, content: "Updated" });
    prismaMock.note.delete.mockResolvedValue({ id: 5 });

    await expect(updateNote("user-1", 5, { content: "Updated" })).resolves.toEqual({ id: 5, content: "Updated" });
    await expect(deleteNote("user-1", 5)).resolves.toEqual({ ok: true });

    expect(prismaMock.note.findFirst).toHaveBeenCalledWith({
      where: { id: 5, phase: { curriculum: { userId: "user-1" } } },
      include: { phase: { include: { curriculum: true } } },
    });
  });
});

