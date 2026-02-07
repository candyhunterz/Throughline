import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { startOfWeek, endOfWeek } from "date-fns";
import { calculateStreak } from "@/lib/utils";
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

  const [weekLogs, allDates, activeCount] = await Promise.all([
    prisma.timeLog.findMany({
      where: {
        curriculum: { userId },
        date: { gte: weekStart, lte: weekEnd },
      },
      select: { minutes: true },
    }),
    prisma.timeLog.findMany({
      where: { curriculum: { userId } },
      select: { date: true },
      orderBy: { date: "desc" },
    }),
    prisma.curriculum.count({
      where: { userId, status: "active" },
    }),
  ]);

  const totalMinutesThisWeek = weekLogs.reduce((sum, log) => sum + log.minutes, 0);
  const streak = calculateStreak(allDates.map((d) => d.date));

  return {
    totalHoursThisWeek: totalMinutesThisWeek / 60,
    streak,
    activeCurriculums: activeCount,
  };
}
