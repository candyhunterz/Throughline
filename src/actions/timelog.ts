"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { timeLogSchema } from "@/lib/validations";

export async function createTimeLog(curriculumId: number, formData: FormData) {
  const userId = await requireAuth();

  if (!curriculumId || !Number.isFinite(curriculumId)) {
    throw new Error(`Invalid curriculum ID: ${curriculumId}`);
  }

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error(`Curriculum ${curriculumId} not found for user`);

  const raw = Object.fromEntries(formData);
  const parsed = timeLogSchema.parse({
    ...raw,
    phaseId: raw.phaseId || undefined,
  });

  // Validate phaseId belongs to this curriculum if provided
  if (parsed.phaseId) {
    const phase = await prisma.phase.findFirst({
      where: { id: parsed.phaseId, curriculumId },
    });
    if (!phase) throw new Error("Phase not found in this curriculum");
  }

  await prisma.timeLog.create({
    data: {
      curriculumId,
      phaseId: parsed.phaseId ?? null,
      date: parsed.date,
      minutes: parsed.minutes,
      description: parsed.description ?? null,
    },
  });

  revalidatePath("/");
  revalidatePath("/learning");
  revalidatePath(`/curriculum/${curriculumId}`);
  revalidatePath("/schedule");
  if (parsed.phaseId) {
    revalidatePath(`/curriculum/${curriculumId}/phase/${parsed.phaseId}`);
  }
}

export async function deleteTimeLog(timeLogId: number, curriculumId: number) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  await prisma.timeLog.deleteMany({
    where: { id: timeLogId, curriculumId },
  });

  revalidatePath("/");
  revalidatePath("/learning");
  revalidatePath(`/curriculum/${curriculumId}`);
  revalidatePath("/schedule");
}
