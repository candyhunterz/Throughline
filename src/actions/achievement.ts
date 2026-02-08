"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { achievementSchema } from "@/lib/validations";

export async function createAchievement(curriculumId: number, formData: FormData) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  const raw = Object.fromEntries(formData);
  const parsed = achievementSchema.parse(raw);

  const achievement = await prisma.achievement.create({
    data: {
      curriculumId,
      title: parsed.title,
      description: parsed.description || null,
      type: parsed.type,
      url: parsed.url || null,
      date: parsed.date ?? new Date(),
      phaseId: parsed.phaseId || null,
    },
  });

  // Log activity for achievement
  await prisma.activity.create({
    data: {
      userId,
      type: "achievement_earned",
      curriculumId,
      curriculumName: curriculum.name,
      curriculumIcon: curriculum.icon,
      targetName: parsed.title,
      targetId: achievement.id,
    },
  });

  revalidatePath(`/curriculum/${curriculumId}`);
}

export async function updateAchievement(id: number, curriculumId: number, formData: FormData) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  const raw = Object.fromEntries(formData);
  const parsed = achievementSchema.parse(raw);

  await prisma.achievement.updateMany({
    where: { id, curriculumId },
    data: {
      title: parsed.title,
      description: parsed.description || null,
      type: parsed.type,
      url: parsed.url || null,
      date: parsed.date ?? new Date(),
      phaseId: parsed.phaseId || null,
    },
  });

  revalidatePath(`/curriculum/${curriculumId}`);
}

export async function deleteAchievement(id: number, curriculumId: number) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  await prisma.achievement.deleteMany({
    where: { id, curriculumId },
  });

  revalidatePath(`/curriculum/${curriculumId}`);
}
