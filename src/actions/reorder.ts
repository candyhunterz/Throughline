"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";

export async function reorderTopics(
  phaseId: number,
  curriculumId: number,
  orderedIds: number[]
) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.topic.update({
        where: { id },
        data: { sortOrder: index },
      })
    )
  );

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}

export async function reorderPhases(
  curriculumId: number,
  orderedIds: number[]
) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.phase.update({
        where: { id },
        data: { phaseNumber: index + 1 },
      })
    )
  );

  revalidatePath(`/curriculum/${curriculumId}`);
}
