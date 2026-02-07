import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import type { ResourceEntry } from "@/types";

export async function getResources(curriculumId?: number): Promise<ResourceEntry[]> {
  const userId = await requireAuth();

  const topics = await prisma.topic.findMany({
    where: {
      phase: {
        curriculum: {
          userId,
          ...(curriculumId ? { id: curriculumId } : {}),
        },
      },
      OR: [
        { courseName: { not: null } },
        { resourceUrl: { not: null } },
        { cost: { not: null } },
      ],
    },
    include: {
      phase: {
        select: {
          id: true,
          name: true,
          curriculum: {
            select: { id: true, name: true, color: true },
          },
        },
      },
    },
    orderBy: [
      { phase: { curriculum: { name: "asc" } } },
      { phase: { phaseNumber: "asc" } },
      { sortOrder: "asc" },
    ],
  });

  return topics.map((topic) => ({
    topicId: topic.id,
    topicName: topic.name,
    courseName: topic.courseName,
    resourceUrl: topic.resourceUrl,
    cost: topic.cost,
    completed: topic.completed,
    phaseName: topic.phase.name,
    phaseId: topic.phase.id,
    curriculumName: topic.phase.curriculum.name,
    curriculumId: topic.phase.curriculum.id,
    curriculumColor: topic.phase.curriculum.color,
  }));
}

export async function getCostSummary() {
  const userId = await requireAuth();

  const curriculums = await prisma.curriculum.findMany({
    where: { userId, status: { not: "archived" } },
    select: {
      id: true,
      name: true,
      color: true,
      budget: true,
      phases: {
        select: {
          topics: {
            select: { cost: true, completed: true },
          },
        },
      },
    },
  });

  return curriculums.map((c) => {
    const allTopics = c.phases.flatMap((p) => p.topics);
    const totalCost = allTopics.reduce((sum, t) => sum + (t.cost ?? 0), 0);
    const spentCost = allTopics
      .filter((t) => t.completed)
      .reduce((sum, t) => sum + (t.cost ?? 0), 0);

    return {
      id: c.id,
      name: c.name,
      color: c.color,
      budget: c.budget,
      totalCost,
      spentCost,
    };
  });
}
