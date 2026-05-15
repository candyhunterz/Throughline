import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  apiToken: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { createApiToken, hashApiToken, listApiTokens, revokeApiToken } from "@/lib/learning/api-token-service";

describe("api token service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("hashes tokens deterministically", () => {
    expect(hashApiToken("tl_example")).toBe(hashApiToken("tl_example"));
    expect(hashApiToken("tl_example")).not.toBe("tl_example");
  });

  it("creates a token, stores only the hash, and returns the raw token once", async () => {
    prismaMock.apiToken.create.mockResolvedValue({
      id: "token-1",
      label: "Hermes",
      scopes: ["learning:write"],
      createdAt: new Date("2026-05-15T00:00:00Z"),
      lastUsedAt: null,
      revokedAt: null,
    });

    const result = await createApiToken("user-1", {
      label: "Hermes",
      scopes: ["learning:write"],
    });

    expect(result.token).toMatch(/^tl_/);
    expect(result.apiToken).toEqual({
      id: "token-1",
      label: "Hermes",
      scopes: ["learning:write"],
      createdAt: new Date("2026-05-15T00:00:00Z"),
      lastUsedAt: null,
      revokedAt: null,
    });
    expect(prismaMock.apiToken.create).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        label: "Hermes",
        scopes: ["learning:write"],
        tokenHash: hashApiToken(result.token),
      },
      select: {
        id: true,
        label: true,
        scopes: true,
        createdAt: true,
        lastUsedAt: true,
        revokedAt: true,
      },
    });
  });

  it("lists active user-owned tokens without token hashes", async () => {
    prismaMock.apiToken.findMany.mockResolvedValue([{ id: "token-1", label: "Hermes" }]);

    await expect(listApiTokens("user-1")).resolves.toEqual([{ id: "token-1", label: "Hermes" }]);
    expect(prismaMock.apiToken.findMany).toHaveBeenCalledWith({
      where: { userId: "user-1", revokedAt: null },
      select: {
        id: true,
        label: true,
        scopes: true,
        createdAt: true,
        lastUsedAt: true,
        revokedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  });

  it("revokes only owned active tokens", async () => {
    prismaMock.apiToken.findFirst.mockResolvedValue({ id: "token-1" });
    prismaMock.apiToken.update.mockResolvedValue({});

    await expect(revokeApiToken("user-1", "token-1")).resolves.toEqual({ ok: true });
    expect(prismaMock.apiToken.findFirst).toHaveBeenCalledWith({
      where: { id: "token-1", userId: "user-1", revokedAt: null },
      select: { id: true },
    });
    expect(prismaMock.apiToken.update).toHaveBeenCalledWith({
      where: { id: "token-1" },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("returns 404 when revoking another user's token", async () => {
    prismaMock.apiToken.findFirst.mockResolvedValue(null);

    await expect(revokeApiToken("user-1", "token-2")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  });
});

