import { prisma } from "@/lib/prisma";
import type { CurriculumWithDetails, PhaseWithDetails } from "@/types";

export async function getSharedCurriculum(token: string): Promise<CurriculumWithDetails | null> {
  return prisma.curriculum.findFirst({
    where: { shareToken: token },
    include: {
      phases: {
        orderBy: { phaseNumber: "asc" },
        include: {
          topics: { orderBy: { sortOrder: "asc" } },
          timeLogs: true,
          notes: { orderBy: { createdAt: "desc" } },
          _count: {
            select: { topics: true, timeLogs: true, notes: true },
          },
        },
      },
      timeLogs: true,
      achievements: { orderBy: { date: "desc" } },
    },
  });
}

export async function getSharedPhase(token: string, phaseId: number): Promise<PhaseWithDetails | null> {
  return prisma.phase.findFirst({
    where: {
      id: phaseId,
      curriculum: { shareToken: token },
    },
    include: {
      topics: { orderBy: { sortOrder: "asc" } },
      timeLogs: { orderBy: { date: "desc" } },
      notes: { orderBy: [{ pinned: "desc" }, { createdAt: "desc" }] },
    },
  });
}
