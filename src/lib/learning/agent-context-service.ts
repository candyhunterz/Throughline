import { prisma } from "@/lib/prisma";
import { calculateStats } from "@/lib/learning/curriculum-service";
import { daysBetween, startOfWeekMonday, addDays } from "@/lib/learning/date-utils";
import type { ApiUser } from "@/lib/api/auth";

function compactProgress(stats: ReturnType<typeof calculateStats>) {
  return {
    phaseCount: stats.phaseCount,
    completedPhaseCount: stats.completedPhaseCount,
    topicCount: stats.topicCount,
    completedTopicCount: stats.completedTopicCount,
    percent: stats.progressPercent,
  };
}

function staleness(lastTouchedAt: Date | null, status: string) {
  const daysSinceLastLog = lastTouchedAt ? daysBetween(lastTouchedAt) : null;
  return {
    lastTouchedAt,
    daysSinceLastLog,
    isStale: status === "active" && (daysSinceLastLog === null || daysSinceLastLog >= 7),
  };
}

export async function getAgentContext(user: ApiUser) {
  const weekStart = startOfWeekMonday();
  const weekEnd = addDays(weekStart, 7);
  const curriculums = await prisma.curriculum.findMany({
    where: { userId: user.id, status: { in: ["active", "paused"] } },
    include: {
      phases: {
        orderBy: { phaseNumber: "asc" },
        include: { topics: { orderBy: { sortOrder: "asc" } } },
      },
      timeLogs: { orderBy: { date: "desc" } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const activeCurriculums = curriculums
    .filter((curriculum) => curriculum.status === "active")
    .map((curriculum) => {
      const stats = calculateStats(curriculum);
      const logsThisWeek = curriculum.timeLogs.filter((log) => log.date >= weekStart && log.date < weekEnd);
      const lastTouchedAt = curriculum.timeLogs[0]?.date ?? null;
      const currentPhase =
        curriculum.phases.find((phase) => phase.status === "in_progress") ??
        curriculum.phases.find((phase) => phase.status !== "complete") ??
        null;
      const nextTopics = curriculum.phases
        .flatMap((phase) =>
          phase.topics
            .filter((topic) => !topic.completed)
            .map((topic) => ({
              id: topic.id,
              name: topic.name,
              phaseId: phase.id,
              phaseName: phase.name,
              phaseNumber: phase.phaseNumber,
              sortOrder: topic.sortOrder,
              estimatedHours: topic.estimatedHours,
              resourceUrl: topic.resourceUrl,
            })),
        )
        .sort((a, b) => {
          const phaseBiasA = currentPhase && a.phaseId === currentPhase.id ? -1000 : 0;
          const phaseBiasB = currentPhase && b.phaseId === currentPhase.id ? -1000 : 0;
          return phaseBiasA - phaseBiasB || a.phaseNumber - b.phaseNumber || a.sortOrder - b.sortOrder;
        })
        .slice(0, 3)
        .map((topic) => ({
          id: topic.id,
          name: topic.name,
          phaseId: topic.phaseId,
          phaseName: topic.phaseName,
          estimatedHours: topic.estimatedHours,
          resourceUrl: topic.resourceUrl,
        }));

      return {
        id: curriculum.id,
        name: curriculum.name,
        description: curriculum.description,
        status: curriculum.status,
        weeklyHourGoal: curriculum.weeklyHourGoal,
        hoursLoggedThisWeek: Number((logsThisWeek.reduce((sum, log) => sum + log.minutes, 0) / 60).toFixed(2)),
        hoursLoggedTotal: stats.totalLoggedHours,
        progress: compactProgress(stats),
        currentPhase: currentPhase
          ? {
              id: currentPhase.id,
              name: currentPhase.name,
              phaseNumber: currentPhase.phaseNumber,
              checkpoint: currentPhase.checkpoint,
              status: currentPhase.status,
            }
          : null,
        nextTopics,
        recentLogs: curriculum.timeLogs.slice(0, 5).map((log) => ({
          id: log.id,
          date: log.date,
          minutes: log.minutes,
          description: log.description,
        })),
        staleness: staleness(lastTouchedAt, curriculum.status),
      };
    });

  const pausedCurriculums = curriculums
    .filter((curriculum) => curriculum.status === "paused")
    .map((curriculum) => {
      const stats = calculateStats(curriculum);
      const lastTouchedAt = curriculum.timeLogs[0]?.date ?? null;
      return {
        id: curriculum.id,
        name: curriculum.name,
        description: curriculum.description,
        status: curriculum.status,
        progress: compactProgress(stats),
        staleness: staleness(lastTouchedAt, curriculum.status),
      };
    });

  const totalMinutesLoggedThisWeek = activeCurriculums.reduce((sum, curriculum) => sum + Math.round(curriculum.hoursLoggedThisWeek * 60), 0);

  return {
    user,
    generatedAt: new Date(),
    activeCurriculums,
    pausedCurriculums,
    summary: {
      totalActiveCurriculums: activeCurriculums.length,
      totalPausedCurriculums: pausedCurriculums.length,
      totalMinutesLoggedThisWeek,
      totalHoursLoggedThisWeek: Number((totalMinutesLoggedThisWeek / 60).toFixed(2)),
      staleCurriculumCount: activeCurriculums.filter((curriculum) => curriculum.staleness.isStale).length,
    },
  };
}
