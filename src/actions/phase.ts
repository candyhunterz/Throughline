"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { phaseSchema } from "@/lib/validations";

export async function createPhase(curriculumId: number, formData: FormData) {
  const userId = await requireAuth();

  // Verify ownership
  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Curriculum not found");

  const raw = Object.fromEntries(formData);
  const parsed = phaseSchema.parse(raw);

  // Get next phase number
  const maxPhase = await prisma.phase.findFirst({
    where: { curriculumId },
    orderBy: { phaseNumber: "desc" },
    select: { phaseNumber: true },
  });

  await prisma.phase.create({
    data: {
      ...parsed,
      curriculumId,
      phaseNumber: (maxPhase?.phaseNumber ?? 0) + 1,
    },
  });

  revalidatePath(`/curriculum/${curriculumId}`);
}

export async function updatePhase(phaseId: number, curriculumId: number, formData: FormData) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Curriculum not found");

  const raw = Object.fromEntries(formData);
  const parsed = phaseSchema.partial().parse(raw);

  await prisma.phase.updateMany({
    where: { id: phaseId, curriculumId },
    data: parsed,
  });

  revalidatePath(`/curriculum/${curriculumId}`);
  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}

export async function updatePhaseStatus(phaseId: number, curriculumId: number, status: string) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Curriculum not found");

  await prisma.phase.updateMany({
    where: { id: phaseId, curriculumId },
    data: { status },
  });

  // Log activity when manually completing a phase
  if (status === "complete") {
    const phase = await prisma.phase.findFirst({
      where: { id: phaseId, curriculumId },
      select: { name: true },
    });
    if (phase) {
      await prisma.activity.create({
        data: {
          userId,
          type: "phase_completed",
          curriculumId,
          curriculumName: curriculum.name,
          curriculumIcon: curriculum.icon,
          targetName: phase.name,
          targetId: phaseId,
        },
      });
    }
  }

  revalidatePath(`/curriculum/${curriculumId}`);
  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}

export async function reorderPhase(phaseId: number, curriculumId: number, direction: "up" | "down") {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Curriculum not found");

  const phases = await prisma.phase.findMany({
    where: { curriculumId },
    orderBy: { phaseNumber: "asc" },
  });

  const currentIndex = phases.findIndex((p) => p.id === phaseId);
  if (currentIndex === -1) return;

  const swapIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
  if (swapIndex < 0 || swapIndex >= phases.length) return;

  const currentPhase = phases[currentIndex];
  const swapPhase = phases[swapIndex];

  await Promise.all([
    prisma.phase.update({
      where: { id: currentPhase.id },
      data: { phaseNumber: swapPhase.phaseNumber },
    }),
    prisma.phase.update({
      where: { id: swapPhase.id },
      data: { phaseNumber: currentPhase.phaseNumber },
    }),
  ]);

  revalidatePath(`/curriculum/${curriculumId}`);
}

export async function updatePhaseDependencies(phaseId: number, curriculumId: number, dependencies: number[]) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Curriculum not found");

  await prisma.phase.updateMany({
    where: { id: phaseId, curriculumId },
    data: { dependencies },
  });

  revalidatePath(`/curriculum/${curriculumId}`);
  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}

export async function deletePhase(phaseId: number, curriculumId: number) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Curriculum not found");

  await prisma.phase.deleteMany({
    where: { id: phaseId, curriculumId },
  });

  revalidatePath(`/curriculum/${curriculumId}`);
}
