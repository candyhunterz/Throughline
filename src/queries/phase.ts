import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import type { PhaseWithDetails } from "@/types";

export async function getPhase(phaseId: number, curriculumId: number): Promise<PhaseWithDetails | null> {
  const userId = await requireAuth();

  const phase = await prisma.phase.findFirst({
    where: {
      id: phaseId,
      curriculumId,
      curriculum: { userId },
    },
    include: {
      topics: { orderBy: { sortOrder: "asc" } },
      timeLogs: { orderBy: { date: "desc" } },
      notes: { orderBy: [{ pinned: "desc" }, { createdAt: "desc" }] },
    },
  });

  return phase;
}
