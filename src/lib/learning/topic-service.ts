import { prisma } from "@/lib/prisma";
import { getPhaseForUser, getTopicForUser } from "@/lib/learning/ownership";
import type { topicCompleteSchema, topicCreateSchema, topicPatchSchema } from "@/lib/learning/validation";
import type { z } from "zod";

type TopicCreateInput = z.infer<typeof topicCreateSchema>;
type TopicPatchInput = z.infer<typeof topicPatchSchema>;
type TopicCompleteInput = z.infer<typeof topicCompleteSchema>;

async function nextTopicOrder(phaseId: number) {
  const maxTopic = await prisma.topic.findFirst({
    where: { phaseId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  return (maxTopic?.sortOrder ?? 0) + 1;
}

function normalizeUrl(value: string | null | undefined) {
  return value === "" ? null : value ?? null;
}

function normalizeTopic(data: TopicCreateInput, sortOrder: number) {
  return {
    name: data.name,
    courseName: data.courseName ?? null,
    resourceUrl: normalizeUrl(data.resourceUrl),
    estimatedHours: data.estimatedHours ?? null,
    cost: data.cost ?? null,
    completed: data.completed ?? false,
    sortOrder,
  };
}

function normalizeTopicPatch(data: TopicPatchInput) {
  return {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.courseName !== undefined ? { courseName: data.courseName } : {}),
    ...(data.resourceUrl !== undefined ? { resourceUrl: normalizeUrl(data.resourceUrl) } : {}),
    ...(data.estimatedHours !== undefined ? { estimatedHours: data.estimatedHours } : {}),
    ...(data.cost !== undefined ? { cost: data.cost } : {}),
    ...(data.completed !== undefined ? { completed: data.completed } : {}),
    ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
  };
}

export async function createTopic(userId: string, phaseId: number, data: TopicCreateInput) {
  await getPhaseForUser(phaseId, userId);
  const sortOrder = data.sortOrder ?? (await nextTopicOrder(phaseId));
  return prisma.topic.create({
    data: {
      ...normalizeTopic(data, sortOrder),
      phaseId,
    },
  });
}

export async function updateTopic(userId: string, topicId: number, data: TopicPatchInput) {
  await getTopicForUser(topicId, userId);
  return prisma.topic.update({
    where: { id: topicId },
    data: normalizeTopicPatch(data),
  });
}

export async function setTopicComplete(userId: string, topicId: number, data: TopicCompleteInput) {
  const existing = await getTopicForUser(topicId, userId);
  const topic = await prisma.topic.update({
    where: { id: topicId },
    data: { completed: data.completed },
  });

  const topics = await prisma.topic.findMany({
    where: { phaseId: existing.phaseId },
    select: { completed: true },
  });
  const allComplete = topics.length > 0 && topics.every((item) => item.completed);

  let phase = existing.phase;
  if (data.completed && allComplete) {
    phase = await prisma.phase.update({
      where: { id: existing.phaseId },
      data: { status: "complete" },
      include: { curriculum: true },
    });
  } else if (!data.completed && existing.phase.status === "complete") {
    phase = await prisma.phase.update({
      where: { id: existing.phaseId },
      data: { status: "in_progress" },
      include: { curriculum: true },
    });
  }

  return { topic, phase };
}

export async function deleteTopic(userId: string, topicId: number) {
  await getTopicForUser(topicId, userId);
  await prisma.topic.delete({ where: { id: topicId } });
  return { ok: true };
}

export { normalizeTopic };

