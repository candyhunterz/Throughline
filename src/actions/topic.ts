"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { topicSchema } from "@/lib/validations";

export async function createTopic(phaseId: number, curriculumId: number, formData: FormData) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  const raw = Object.fromEntries(formData);
  const tagsRaw = formData.get("tags");
  const tags = tagsRaw ? JSON.parse(tagsRaw as string) : [];
  const parsed = topicSchema.parse({
    ...raw,
    resourceUrl: raw.resourceUrl || undefined,
    estimatedHours: raw.estimatedHours || undefined,
    cost: raw.cost || undefined,
    tags,
  });

  const maxOrder = await prisma.topic.findFirst({
    where: { phaseId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  await prisma.topic.create({
    data: {
      ...parsed,
      phaseId,
      sortOrder: (maxOrder?.sortOrder ?? 0) + 1,
    },
  });

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}

export async function toggleTopic(topicId: number, curriculumId: number, phaseId: number) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  const topic = await prisma.topic.findFirst({
    where: { id: topicId, phaseId },
  });
  if (!topic) throw new Error("Topic not found");

  const newCompleted = !topic.completed;

  await prisma.topic.update({
    where: { id: topicId },
    data: { completed: newCompleted },
  });

  // Log activity when completing a topic
  if (newCompleted) {
    await prisma.activity.create({
      data: {
        userId,
        type: "topic_completed",
        curriculumId,
        curriculumName: curriculum.name,
        curriculumIcon: curriculum.icon,
        targetName: topic.name,
        targetId: topicId,
      },
    });
  }

  // Auto-update phase status based on topic completion
  const topics = await prisma.topic.findMany({
    where: { phaseId },
    select: { completed: true },
  });

  const allCompleted = topics.length > 0 && topics.every((t) => t.completed);

  if (allCompleted) {
    const phase = await prisma.phase.update({
      where: { id: phaseId },
      data: { status: "complete" },
    });

    // Log phase completion activity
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
  } else {
    // If unchecking a topic on a completed phase, revert to in_progress
    const phase = await prisma.phase.findFirst({
      where: { id: phaseId },
      select: { status: true },
    });
    if (phase?.status === "complete") {
      await prisma.phase.update({
        where: { id: phaseId },
        data: { status: "in_progress" },
      });
    }
  }

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
  revalidatePath(`/curriculum/${curriculumId}`);
  revalidatePath("/resources");
}

export async function updateTopic(topicId: number, curriculumId: number, phaseId: number, data: Record<string, unknown>) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  const parsed = topicSchema.partial().parse(data);

  await prisma.topic.updateMany({
    where: { id: topicId, phaseId },
    data: parsed,
  });

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
  revalidatePath(`/curriculum/${curriculumId}`);
}

export async function deleteTopic(topicId: number, curriculumId: number, phaseId: number) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  await prisma.topic.deleteMany({
    where: { id: topicId, phaseId },
  });

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}
