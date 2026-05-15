import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  curriculum: { findFirst: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { getCurriculumForUser } from "@/lib/learning/ownership";

describe("ownership helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("scopes curriculum lookup to the authenticated user", async () => {
    prismaMock.curriculum.findFirst.mockResolvedValue({ id: 1, userId: "user-1" });

    await expect(getCurriculumForUser(1, "user-1")).resolves.toEqual({ id: 1, userId: "user-1" });
    expect(prismaMock.curriculum.findFirst).toHaveBeenCalledWith({
      where: { id: 1, userId: "user-1" },
    });
  });

  it("returns 404 for missing or cross-user curriculums", async () => {
    prismaMock.curriculum.findFirst.mockResolvedValue(null);

    await expect(getCurriculumForUser(1, "user-2")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  });
});

