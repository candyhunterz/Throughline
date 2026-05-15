import { prisma } from "@/lib/prisma";
import { assertPhaseBelongsToCurriculum, getCurriculumForUser, getTimeLogForUser } from "@/lib/learning/ownership";
import type { timeLogCreateSchema } from "@/lib/learning/validation";
import type { z } from "zod";

type TimeLogCreateInput = z.infer<typeof timeLogCreateSchema>;

export async function createTimeLog(userId: string, data: TimeLogCreateInput) {
  await getCurriculumForUser(data.curriculumId, userId);
  const phase = data.phaseId ? await assertPhaseBelongsToCurriculum(data.phaseId, data.curriculumId) : null;

  const timeLog = await prisma.timeLog.create({
    data: {
      curriculumId: data.curriculumId,
      phaseId: data.phaseId ?? null,
      date: data.date ? new Date(data.date) : new Date(),
      minutes: data.minutes,
      description: data.description ?? null,
    },
  });

  if (phase?.status === "not_started") {
    await prisma.phase.update({
      where: { id: phase.id },
      data: { status: "in_progress" },
    });
  }

  return timeLog;
}

export async function listTimeLogs(
  userId: string,
  filters: { curriculumId?: number; phaseId?: number; from?: Date; to?: Date },
) {
  if (filters.curriculumId) {
    await getCurriculumForUser(filters.curriculumId, userId);
  }
  if (filters.phaseId) {
    const phase = await prisma.phase.findFirst({
      where: {
        id: filters.phaseId,
        curriculum: {
          userId,
          ...(filters.curriculumId ? { id: filters.curriculumId } : {}),
        },
      },
    });
    if (!phase) return [];
  }

  return prisma.timeLog.findMany({
    where: {
      curriculum: { userId },
      ...(filters.curriculumId ? { curriculumId: filters.curriculumId } : {}),
      ...(filters.phaseId ? { phaseId: filters.phaseId } : {}),
      ...(filters.from || filters.to
        ? {
            date: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { date: "desc" },
  });
}

export async function deleteTimeLog(userId: string, timeLogId: number) {
  await getTimeLogForUser(timeLogId, userId);
  await prisma.timeLog.delete({ where: { id: timeLogId } });
  return { ok: true };
}

