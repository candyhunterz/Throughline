import { prisma } from "@/lib/prisma";
import { getCurriculumForUser } from "@/lib/learning/ownership";
import type { ProgressStats } from "@/lib/learning/types";
import type { curriculumCreateSchema, curriculumPatchSchema } from "@/lib/learning/validation";
import type { z } from "zod";

type CurriculumCreateInput = z.infer<typeof curriculumCreateSchema>;
type CurriculumPatchInput = z.infer<typeof curriculumPatchSchema>;

const statusRank: Record<string, number> = {
  active: 0,
  paused: 1,
  complete: 2,
  archived: 3,
};

function toDate(value: string | undefined) {
  return value ? new Date(value) : undefined;
}

export function calculateStats(curriculum: {
  phases: {
    status: string;
    estimatedHours: number;
    topics: { completed: boolean; estimatedHours: number | null }[];
  }[];
  timeLogs: { minutes: number }[];
}): ProgressStats {
  const phaseCount = curriculum.phases.length;
  const completedPhaseCount = curriculum.phases.filter((phase) => phase.status === "complete").length;
  const topics = curriculum.phases.flatMap((phase) => phase.topics);
  const topicCount = topics.length;
  const completedTopicCount = topics.filter((topic) => topic.completed).length;
  const totalLoggedMinutes = curriculum.timeLogs.reduce((sum, log) => sum + log.minutes, 0);
  const phaseEstimate = curriculum.phases.reduce((sum, phase) => sum + phase.estimatedHours, 0);
  const topicEstimate = topics.reduce((sum, topic) => sum + (topic.estimatedHours ?? 0), 0);
  const estimatedHours = phaseEstimate || topicEstimate || null;
  const progressPercent =
    topicCount > 0
      ? Math.round((completedTopicCount / topicCount) * 100)
      : phaseCount > 0
        ? Math.round((completedPhaseCount / phaseCount) * 100)
        : 0;

  return {
    phaseCount,
    completedPhaseCount,
    topicCount,
    completedTopicCount,
    totalLoggedMinutes,
    totalLoggedHours: Number((totalLoggedMinutes / 60).toFixed(2)),
    estimatedHours,
    progressPercent,
  };
}

function withStats<T extends { phases: { status: string; estimatedHours: number; topics: { completed: boolean; estimatedHours: number | null }[] }[]; timeLogs: { minutes: number }[] }>(
  curriculum: T,
) {
  return {
    ...curriculum,
    stats: calculateStats(curriculum),
  };
}

function normalizeCurriculumCreate(data: CurriculumCreateInput, userId: string) {
  return {
    userId,
    name: data.name,
    description: data.description ?? null,
    color: data.color ?? "#3b82f6",
    icon: data.icon ?? null,
    status: data.status ?? "active",
    startDate: data.startDate ? toDate(data.startDate) : null,
    weeklyHourGoal: data.weeklyHourGoal ?? null,
    budget: data.budget ?? null,
  };
}

function normalizeCurriculumPatch(data: CurriculumPatchInput) {
  return {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.description !== undefined ? { description: data.description } : {}),
    ...(data.color !== undefined ? { color: data.color } : {}),
    ...(data.icon !== undefined ? { icon: data.icon } : {}),
    ...(data.status !== undefined ? { status: data.status } : {}),
    ...(data.startDate !== undefined ? { startDate: toDate(data.startDate) ?? null } : {}),
    ...(data.weeklyHourGoal !== undefined ? { weeklyHourGoal: data.weeklyHourGoal } : {}),
    ...(data.budget !== undefined ? { budget: data.budget } : {}),
  };
}

export async function listCurriculums(userId: string) {
  const curriculums = await prisma.curriculum.findMany({
    where: { userId },
    include: {
      phases: { include: { topics: true } },
      timeLogs: true,
    },
  });

  return curriculums
    .sort((a, b) => (statusRank[a.status] ?? 99) - (statusRank[b.status] ?? 99) || b.updatedAt.getTime() - a.updatedAt.getTime())
    .map(withStats);
}

export async function createCurriculum(userId: string, data: CurriculumCreateInput) {
  return prisma.curriculum.create({
    data: normalizeCurriculumCreate(data, userId),
  });
}

export async function getCurriculumDetail(userId: string, curriculumId: number) {
  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
    include: {
      phases: {
        orderBy: { phaseNumber: "asc" },
        include: {
          topics: { orderBy: { sortOrder: "asc" } },
          notes: { orderBy: { createdAt: "desc" } },
          timeLogs: { orderBy: { date: "desc" } },
        },
      },
      timeLogs: { orderBy: { date: "desc" }, take: 25 },
    },
  });

  if (!curriculum) return null;
  return withStats(curriculum);
}

export async function updateCurriculum(userId: string, curriculumId: number, data: CurriculumPatchInput) {
  await getCurriculumForUser(curriculumId, userId);
  return prisma.curriculum.update({
    where: { id: curriculumId },
    data: normalizeCurriculumPatch(data),
  });
}

export async function archiveCurriculum(userId: string, curriculumId: number) {
  await getCurriculumForUser(curriculumId, userId);
  const curriculum = await prisma.curriculum.update({
    where: { id: curriculumId },
    data: { status: "archived" },
  });
  return { ok: true, curriculum };
}

export { normalizeCurriculumCreate };

