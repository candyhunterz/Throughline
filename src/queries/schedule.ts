import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { startOfWeek, endOfWeek, addWeeks, subWeeks } from "date-fns";
import type { ScheduleEntry } from "@/types";

export async function getScheduleEntries(weekOffset: number = 0): Promise<ScheduleEntry[]> {
  const userId = await requireAuth();

  const now = new Date();
  const targetWeekStart = weekOffset === 0
    ? startOfWeek(now, { weekStartsOn: 1 })
    : weekOffset > 0
    ? startOfWeek(addWeeks(now, weekOffset), { weekStartsOn: 1 })
    : startOfWeek(subWeeks(now, Math.abs(weekOffset)), { weekStartsOn: 1 });
  const targetWeekEnd = endOfWeek(targetWeekStart, { weekStartsOn: 1 });

  const logs = await prisma.timeLog.findMany({
    where: {
      curriculum: { userId },
      date: { gte: targetWeekStart, lte: targetWeekEnd },
    },
    include: {
      curriculum: { select: { name: true, color: true } },
      phase: { select: { name: true } },
    },
    orderBy: { date: "asc" },
  });

  return logs.map((log) => ({
    id: log.id,
    curriculumId: log.curriculumId,
    curriculumName: log.curriculum.name,
    curriculumColor: log.curriculum.color,
    phaseName: log.phase?.name ?? null,
    date: log.date,
    minutes: log.minutes,
    description: log.description,
  }));
}

export async function getActiveCurriculumsForFilter() {
  const userId = await requireAuth();

  return prisma.curriculum.findMany({
    where: { userId, status: { not: "archived" } },
    select: { id: true, name: true, color: true },
    orderBy: { name: "asc" },
  });
}
