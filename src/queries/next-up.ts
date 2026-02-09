import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";

export type NextUpData = {
  topicId: number;
  topicName: string;
  estimatedHours: number | null;
  phaseId: number;
  phaseName: string;
  phaseNumber: number;
  curriculumId: number;
  curriculumName: string;
  curriculumColor: string;
  curriculumIcon: string | null;
} | null;

export async function getNextUp(): Promise<NextUpData> {
  const userId = await requireAuth();

  // Get active curriculums ordered by most recent time log
  const curriculums = await prisma.curriculum.findMany({
    where: { userId, status: "active" },
    select: {
      id: true,
      name: true,
      color: true,
      icon: true,
      timeLogs: {
        orderBy: { date: "desc" },
        take: 1,
        select: { date: true },
      },
    },
  });

  // Sort by most recently studied first, then by id for those with no logs
  curriculums.sort((a, b) => {
    const aDate = a.timeLogs[0]?.date?.getTime() ?? 0;
    const bDate = b.timeLogs[0]?.date?.getTime() ?? 0;
    if (aDate !== bDate) return bDate - aDate;
    return a.id - b.id;
  });

  // For each curriculum, find the first incomplete topic
  for (const curriculum of curriculums) {
    const phase = await prisma.phase.findFirst({
      where: {
        curriculumId: curriculum.id,
        status: { not: "complete" },
      },
      orderBy: { phaseNumber: "asc" },
      select: {
        id: true,
        name: true,
        phaseNumber: true,
        topics: {
          where: { completed: false },
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: {
            id: true,
            name: true,
            estimatedHours: true,
          },
        },
      },
    });

    if (phase && phase.topics.length > 0) {
      const topic = phase.topics[0];
      return {
        topicId: topic.id,
        topicName: topic.name,
        estimatedHours: topic.estimatedHours,
        phaseId: phase.id,
        phaseName: phase.name,
        phaseNumber: phase.phaseNumber,
        curriculumId: curriculum.id,
        curriculumName: curriculum.name,
        curriculumColor: curriculum.color,
        curriculumIcon: curriculum.icon,
      };
    }
  }

  return null;
}
