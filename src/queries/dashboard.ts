import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { startOfWeek, endOfWeek } from "date-fns";
import type { DashboardCurriculum, DashboardStats } from "@/types";

export async function getDashboardCurriculums(): Promise<DashboardCurriculum[]> {
  const userId = await requireAuth();

  return prisma.curriculum.findMany({
    where: { userId, status: { not: "archived" } },
    include: {
      phases: {
        orderBy: { phaseNumber: "asc" },
        include: {
          topics: { select: { completed: true } },
          _count: { select: { timeLogs: true } },
        },
      },
      timeLogs: {
        select: { minutes: true, date: true },
      },
      _count: { select: { phases: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const userId = await requireAuth();

  const now = new Date();
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

  const [weekLogs, activeCount] = await Promise.all([
    prisma.timeLog.findMany({
      where: {
        curriculum: { userId },
        date: { gte: weekStart, lte: weekEnd },
      },
      select: { minutes: true },
    }),
    prisma.curriculum.count({
      where: { userId, status: "active" },
    }),
  ]);

  const totalMinutesThisWeek = weekLogs.reduce((sum, log) => sum + log.minutes, 0);

  return {
    totalHoursThisWeek: totalMinutesThisWeek / 60,
    activeCurriculums: activeCount,
  };
}
