import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { notFound } from "@/lib/api/errors";
import type { apiTokenCreateSchema } from "@/lib/learning/validation";
import type { z } from "zod";

type ApiTokenCreateInput = z.infer<typeof apiTokenCreateSchema>;

export function hashApiToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generateRawApiToken() {
  return `tl_${crypto.randomBytes(32).toString("base64url")}`;
}

export async function listApiTokens(userId: string) {
  return prisma.apiToken.findMany({
    where: { userId, revokedAt: null },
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
}

export async function createApiToken(userId: string, data: ApiTokenCreateInput) {
  const token = generateRawApiToken();
  const apiToken = await prisma.apiToken.create({
    data: {
      userId,
      label: data.label,
      scopes: data.scopes,
      tokenHash: hashApiToken(token),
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

  return {
    apiToken,
    token,
  };
}

export async function revokeApiToken(userId: string, tokenId: string) {
  const apiToken = await prisma.apiToken.findFirst({
    where: { id: tokenId, userId, revokedAt: null },
    select: { id: true },
  });

  if (!apiToken) {
    throw notFound("API token not found");
  }

  await prisma.apiToken.update({
    where: { id: tokenId },
    data: { revokedAt: new Date() },
  });

  return { ok: true };
}

