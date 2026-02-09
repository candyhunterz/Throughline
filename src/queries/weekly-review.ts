import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { startOfWeek, endOfWeek, subWeeks, getDay } from "date-fns";
import { calculateStreak } from "@/lib/utils";
import type { WeeklyReviewData } from "@/types";

export type { WeeklyReviewData };

export async function getWeeklyReview(): Promise<WeeklyReviewData> {
  const userId = await requireAuth();

  const now = new Date();
  const thisWeekStart = startOfWeek(now, { weekStartsOn: 1 });
  const thisWeekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const lastWeekStart = startOfWeek(subWeeks(now, 1), { weekStartsOn: 1 });
  const lastWeekEnd = endOfWeek(subWeeks(now, 1), { weekStartsOn: 1 });

  const [
    thisWeekLogs,
    lastWeekLogs,
    topicsThisWeek,
    topicsLastWeek,
    allDates,
    curriculums,
    user,
  ] = await Promise.all([
    prisma.timeLog.findMany({
      where: {
        curriculum: { userId },
        date: { gte: thisWeekStart, lte: thisWeekEnd },
      },
      select: { minutes: true, curriculumId: true, date: true },
    }),
    prisma.timeLog.findMany({
      where: {
        curriculum: { userId },
        date: { gte: lastWeekStart, lte: lastWeekEnd },
      },
      select: { minutes: true, curriculumId: true },
    }),
    prisma.topic.count({
      where: {
        phase: { curriculum: { userId } },
        completed: true,
        updatedAt: { gte: thisWeekStart, lte: thisWeekEnd },
      },
    }),
    prisma.topic.count({
      where: {
        phase: { curriculum: { userId } },
        completed: true,
        updatedAt: { gte: lastWeekStart, lte: lastWeekEnd },
      },
    }),
    prisma.timeLog.findMany({
      where: { curriculum: { userId } },
      select: { date: true },
      orderBy: { date: "desc" },
    }),
    prisma.curriculum.findMany({
      where: { userId, status: "active" },
      select: { id: true, name: true, color: true, weeklyHourGoal: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { weeklyDaysGoal: true },
    }),
  ]);

  const curriculumMap = new Map(
    curriculums.map((c) => [c.id, { name: c.name, color: c.color }])
  );

  function aggregateByCurriculum(logs: { minutes: number; curriculumId: number }[]) {
    const map = new Map<number, number>();
    for (const log of logs) {
      map.set(log.curriculumId, (map.get(log.curriculumId) ?? 0) + log.minutes);
    }
    return Array.from(map.entries()).map(([curriculumId, minutes]) => {
      const info = curriculumMap.get(curriculumId);
      return {
        curriculumId,
        curriculumName: info?.name ?? "Unknown",
        color: info?.color ?? "#888888",
        minutes,
      };
    });
  }

  const totalGoalMinutes = curriculums.reduce(
    (sum, c) => sum + (c.weeklyHourGoal ?? 0) * 60,
    0
  );

  const streak = calculateStreak(allDates.map((d) => d.date));
  const totalMinutesThisWeek = thisWeekLogs.reduce((sum, l) => sum + l.minutes, 0);

  // Compute active days this week (0=Mon through 6=Sun)
  const activeDaySet = new Set<number>();
  for (const log of thisWeekLogs) {
    // getDay returns 0=Sun, 1=Mon ... 6=Sat
    // Convert to 0=Mon through 6=Sun
    const jsDay = getDay(log.date);
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    activeDaySet.add(dayIndex);
  }
  const activeDays = Array.from(activeDaySet).sort();

  return {
    thisWeek: aggregateByCurriculum(thisWeekLogs),
    lastWeek: aggregateByCurriculum(lastWeekLogs),
    topicsCompletedThisWeek: topicsThisWeek,
    topicsCompletedLastWeek: topicsLastWeek,
    streak,
    weeklyGoalMinutes: totalGoalMinutes,
    totalMinutesThisWeek,
    weeklyDaysGoal: user?.weeklyDaysGoal ?? 0,
    studyDaysThisWeek: activeDaySet.size,
    activeDays,
  };
}
