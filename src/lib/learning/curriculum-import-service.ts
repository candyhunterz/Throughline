import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { conflict } from "@/lib/api/errors";
import { normalizeCurriculumCreate } from "@/lib/learning/curriculum-service";
import { normalizePhase } from "@/lib/learning/phase-service";
import { normalizeTopic } from "@/lib/learning/topic-service";
import type { curriculumImportSchema } from "@/lib/learning/validation";
import type { z } from "zod";

type CurriculumImportInput = z.infer<typeof curriculumImportSchema>;

const IMPORT_ENDPOINT = "/api/agent/curriculums/import";

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`)
    .join(",")}}`;
}

function requestHash(data: CurriculumImportInput) {
  const payload: Omit<CurriculumImportInput, "idempotencyKey"> = {
    curriculum: data.curriculum,
    phases: data.phases,
  };
  return crypto.createHash("sha256").update(stableStringify(payload)).digest("hex");
}

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

async function getImportedCurriculum(userId: string, curriculumId: number) {
  return prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
    include: {
      phases: {
        orderBy: { phaseNumber: "asc" },
        include: { topics: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });
}

type ImportedCurriculum = NonNullable<Awaited<ReturnType<typeof getImportedCurriculum>>>;

export async function importCurriculum(userId: string, data: CurriculumImportInput): Promise<ImportedCurriculum> {
  const idempotencyKey = data.idempotencyKey;
  const hash = idempotencyKey ? requestHash(data) : null;

  if (idempotencyKey && hash) {
    const existing = await prisma.agentRequest.findUnique({
      where: {
        userId_endpoint_idempotencyKey: {
          userId,
          endpoint: IMPORT_ENDPOINT,
          idempotencyKey,
        },
      },
    });

    if (existing) {
      if (existing.requestHash !== hash) {
        throw conflict("Idempotency key was already used with a different request body", {
          idempotencyKey,
        });
      }

      if (existing.resourceId) {
        const curriculum = await getImportedCurriculum(userId, existing.resourceId);
        if (curriculum) return curriculum;
      }

      throw conflict("Idempotency key is already associated with an incomplete import", {
        idempotencyKey,
      });
    }
  }

  const createImport = () =>
    prisma.$transaction(async (tx) => {
    const agentRequest =
      idempotencyKey && hash
        ? await tx.agentRequest.create({
            data: {
              userId,
              endpoint: IMPORT_ENDPOINT,
              idempotencyKey,
              requestHash: hash,
              resourceType: "curriculum",
            },
          })
        : null;

    const createdCurriculum = await tx.curriculum.create({
      data: normalizeCurriculumCreate(data.curriculum, userId),
    });

    for (const [phaseIndex, phaseInput] of data.phases.entries()) {
      const createdPhase = await tx.phase.create({
        data: {
          ...normalizePhase(phaseInput, phaseInput.phaseNumber ?? phaseIndex + 1),
          curriculumId: createdCurriculum.id,
        },
      });

      for (const [topicIndex, topicInput] of (phaseInput.topics ?? []).entries()) {
        await tx.topic.create({
          data: {
            ...normalizeTopic(topicInput, topicInput.sortOrder ?? topicIndex + 1),
            phaseId: createdPhase.id,
          },
        });
      }
    }

    if (agentRequest) {
      await tx.agentRequest.update({
        where: { id: agentRequest.id },
        data: { resourceId: createdCurriculum.id },
      });
    }

    return tx.curriculum.findUniqueOrThrow({
      where: { id: createdCurriculum.id },
      include: {
        phases: {
          orderBy: { phaseNumber: "asc" },
          include: { topics: { orderBy: { sortOrder: "asc" } } },
        },
      },
    });
    });

  const curriculum = await createImport().catch(async (error: unknown) => {
    if (idempotencyKey && hash && isUniqueConstraintError(error)) {
      return importCurriculum(userId, data);
    }

    throw error;
  });

  return curriculum;
}

export const curriculumImportIdempotency = {
  requestHash,
  stableStringify,
};
