import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import type { CurriculumWithDetails } from "@/types";

export async function getCurriculum(id: number): Promise<CurriculumWithDetails | null> {
  const userId = await requireAuth();

  return prisma.curriculum.findFirst({
    where: { id, userId },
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
