import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashApiToken } from "@/lib/learning/api-token-service";

const authMock = vi.hoisted(() => vi.fn());
const prismaMock = vi.hoisted(() => ({
  apiToken: {
    findFirst: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { requireSessionUser, requireUser } from "@/lib/api/auth";

function bearerRequest(token: string) {
  return new Request("http://localhost/api/agent/context", {
    headers: { authorization: `Bearer ${token}` },
  });
}

describe("API auth helper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps existing session auth working", async () => {
    authMock.mockResolvedValue({
      user: { id: "user-1", name: "N", email: "n@example.com" },
    });

    await expect(requireUser(undefined, "learning:write")).resolves.toEqual({
      id: "user-1",
      name: "N",
      email: "n@example.com",
      authType: "session",
      scopes: ["learning:read", "learning:write", "life:read", "life:write", "life:sensitive", "life:reviews"],
    });
  });

  it("supports valid bearer token auth and updates lastUsedAt", async () => {
    const rawToken = "tl_valid";
    prismaMock.apiToken.findFirst.mockResolvedValue({
      id: "token-1",
      label: "Hermes",
      scopes: ["learning:read"],
      user: { id: "user-1", name: null, email: "n@example.com" },
    });
    prismaMock.apiToken.update.mockResolvedValue({});

    await expect(requireUser(bearerRequest(rawToken), "learning:read")).resolves.toEqual({
      id: "user-1",
      name: null,
      email: "n@example.com",
      authType: "token",
      scopes: ["learning:read"],
      tokenId: "token-1",
      tokenLabel: "Hermes",
    });

    expect(prismaMock.apiToken.findFirst).toHaveBeenCalledWith({
      where: {
        tokenHash: hashApiToken(rawToken),
        revokedAt: null,
      },
      include: { user: true },
    });
    expect(prismaMock.apiToken.update).toHaveBeenCalledWith({
      where: { id: "token-1" },
      data: { lastUsedAt: expect.any(Date) },
    });
  });

  it("rejects invalid or revoked bearer tokens", async () => {
    prismaMock.apiToken.findFirst.mockResolvedValue(null);

    await expect(requireUser(bearerRequest("tl_invalid"), "learning:read")).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      status: 401,
    });
    expect(prismaMock.apiToken.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ revokedAt: null }),
      }),
    );
  });

  it("prevents read-only tokens from mutating", async () => {
    prismaMock.apiToken.findFirst.mockResolvedValue({
      id: "token-1",
      scopes: ["learning:read"],
      user: { id: "user-1", name: null, email: null },
    });

    await expect(requireUser(bearerRequest("tl_read"), "learning:write")).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    expect(prismaMock.apiToken.update).not.toHaveBeenCalled();
  });

  it("lets write tokens read and mutate", async () => {
    prismaMock.apiToken.findFirst.mockResolvedValue({
      id: "token-1",
      scopes: ["learning:write"],
      user: { id: "user-1", name: null, email: null },
    });
    prismaMock.apiToken.update.mockResolvedValue({});

    await expect(requireUser(bearerRequest("tl_write"), "learning:read")).resolves.toMatchObject({
      id: "user-1",
      authType: "token",
    });
    await expect(requireUser(bearerRequest("tl_write"), "learning:write")).resolves.toMatchObject({
      id: "user-1",
      authType: "token",
    });
  });

  it("requires a browser session for token management auth", async () => {
    authMock.mockResolvedValue(null);

    await expect(requireSessionUser()).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      status: 401,
    });
  });
});

