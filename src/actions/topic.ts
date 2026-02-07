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

  await prisma.topic.update({
    where: { id: topicId },
    data: { completed: !topic.completed },
  });

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
  revalidatePath(`/curriculum/${curriculumId}`);
  revalidatePath("/resources");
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
