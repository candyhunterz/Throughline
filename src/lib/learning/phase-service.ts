import { prisma } from "@/lib/prisma";
import { getCurriculumForUser, getPhaseForUser } from "@/lib/learning/ownership";
import type { phaseCreateSchema, phasePatchSchema } from "@/lib/learning/validation";
import type { z } from "zod";

type PhaseCreateInput = z.infer<typeof phaseCreateSchema>;
type PhasePatchInput = z.infer<typeof phasePatchSchema>;

async function nextPhaseNumber(curriculumId: number) {
  const maxPhase = await prisma.phase.findFirst({
    where: { curriculumId },
    orderBy: { phaseNumber: "desc" },
    select: { phaseNumber: true },
  });
  return (maxPhase?.phaseNumber ?? 0) + 1;
}

function normalizePhase(data: PhaseCreateInput, phaseNumber: number) {
  return {
    name: data.name,
    description: data.description ?? "",
    status: data.status ?? "not_started",
    phaseNumber,
    weekStart: data.weekStart ?? 1,
    weekEnd: data.weekEnd ?? 4,
    estimatedHours: data.estimatedHours ?? 0,
    checkpoint: data.checkpoint ?? null,
  };
}

function normalizePhasePatch(data: PhasePatchInput) {
  return {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.description !== undefined ? { description: data.description ?? "" } : {}),
    ...(data.status !== undefined ? { status: data.status } : {}),
    ...(data.phaseNumber !== undefined ? { phaseNumber: data.phaseNumber } : {}),
    ...(data.weekStart !== undefined ? { weekStart: data.weekStart } : {}),
    ...(data.weekEnd !== undefined ? { weekEnd: data.weekEnd } : {}),
    ...(data.estimatedHours !== undefined ? { estimatedHours: data.estimatedHours } : {}),
    ...(data.checkpoint !== undefined ? { checkpoint: data.checkpoint } : {}),
  };
}

export async function createPhase(userId: string, curriculumId: number, data: PhaseCreateInput) {
  await getCurriculumForUser(curriculumId, userId);
  const phaseNumber = data.phaseNumber ?? (await nextPhaseNumber(curriculumId));
  return prisma.phase.create({
    data: {
      ...normalizePhase(data, phaseNumber),
      curriculumId,
    },
  });
}

export async function updatePhase(userId: string, phaseId: number, data: PhasePatchInput) {
  await getPhaseForUser(phaseId, userId);
  return prisma.phase.update({
    where: { id: phaseId },
    data: normalizePhasePatch(data),
  });
}

export async function deletePhase(userId: string, phaseId: number) {
  await getPhaseForUser(phaseId, userId);
  await prisma.phase.delete({ where: { id: phaseId } });
  return { ok: true };
}

export { normalizePhase };

