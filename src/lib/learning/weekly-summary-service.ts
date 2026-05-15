import { prisma } from "@/lib/prisma";
import { addDays, daysBetween, startOfWeekMonday } from "@/lib/learning/date-utils";

export async function getWeeklySummary(userId: string, requestedWeekStart?: Date) {
  const weekStart = requestedWeekStart ? startOfWeekMonday(requestedWeekStart) : startOfWeekMonday();
  const weekEnd = addDays(weekStart, 7);

  const [logs, curriculums] = await Promise.all([
    prisma.timeLog.findMany({
      where: {
        curriculum: { userId },
        date: { gte: weekStart, lt: weekEnd },
      },
      include: { curriculum: true, phase: true },
      orderBy: { date: "desc" },
    }),
    prisma.curriculum.findMany({
      where: { userId, status: { in: ["active", "paused"] } },
      include: { timeLogs: { orderBy: { date: "desc" }, take: 1 } },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const logsByCurriculum = new Map<number, typeof logs>();
  for (const log of logs) {
    logsByCurriculum.set(log.curriculumId, [...(logsByCurriculum.get(log.curriculumId) ?? []), log]);
  }

  const byCurriculum = curriculums
    .map((curriculum) => {
      const curriculumLogs = logsByCurriculum.get(curriculum.id) ?? [];
      const minutesLogged = curriculumLogs.reduce((sum, log) => sum + log.minutes, 0);
      return {
        curriculumId: curriculum.id,
        name: curriculum.name,
        status: curriculum.status,
        weeklyHourGoal: curriculum.weeklyHourGoal,
        minutesLogged,
        hoursLogged: Number((minutesLogged / 60).toFixed(2)),
        goalProgressPercent: curriculum.weeklyHourGoal ? Math.round((minutesLogged / 60 / curriculum.weeklyHourGoal) * 100) : null,
        logs: curriculumLogs.map((log) => ({
          id: log.id,
          date: log.date,
          minutes: log.minutes,
          description: log.description,
          phaseId: log.phaseId,
          phaseName: log.phase?.name ?? null,
        })),
      };
    })
    .filter((curriculum) => curriculum.minutesLogged > 0 || curriculum.status === "active");

  const totalMinutes = logs.reduce((sum, log) => sum + log.minutes, 0);
  const staleCurriculums = curriculums
    .filter((curriculum) => curriculum.status === "active")
    .map((curriculum) => {
      const lastTouchedAt = curriculum.timeLogs[0]?.date ?? null;
      return {
        id: curriculum.id,
        name: curriculum.name,
        status: curriculum.status,
        lastTouchedAt,
        daysSinceLastLog: lastTouchedAt ? daysBetween(lastTouchedAt) : null,
      };
    })
    .filter((curriculum) => curriculum.daysSinceLastLog === null || curriculum.daysSinceLastLog >= 7);

  return {
    weekStart,
    weekEnd,
    totalMinutes,
    totalHours: Number((totalMinutes / 60).toFixed(2)),
    byCurriculum,
    staleCurriculums,
  };
}

