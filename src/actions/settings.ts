"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";

type ImportedTopic = {
  name: string;
  courseName?: string | null;
  resourceUrl?: string | null;
  estimatedHours?: number | null;
  cost?: number | null;
  completed?: boolean;
  sortOrder?: number;
};

type ImportedTimeLog = {
  date: string | Date;
  minutes: number;
  description?: string | null;
};

type ImportedNote = {
  content: string;
};

type ImportedPhase = {
  name: string;
  phaseNumber: number;
  description?: string | null;
  status?: string;
  weekStart?: number;
  weekEnd?: number;
  estimatedHours?: number;
  checkpoint?: string | null;
  topics?: ImportedTopic[];
  timeLogs?: ImportedTimeLog[];
  notes?: ImportedNote[];
};

type ImportedCurriculum = {
  name: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
  status?: string;
  startDate?: string | Date | null;
  weeklyHourGoal?: number | null;
  budget?: number | null;
  phases?: ImportedPhase[];
};

export async function exportUserData() {
  const userId = await requireAuth();

  const curriculums = await prisma.curriculum.findMany({
    where: { userId },
    include: {
      phases: {
        include: {
          topics: true,
          timeLogs: true,
          notes: true,
        },
      },
      timeLogs: true,
    },
  });

  return JSON.stringify(curriculums, null, 2);
}

export async function importUserData(jsonData: string) {
  const userId = await requireAuth();

  const data: unknown = JSON.parse(jsonData);

  if (!Array.isArray(data)) {
    throw new Error("Invalid data format: expected an array of curriculums");
  }

  const curriculums = data as ImportedCurriculum[];

  for (const curriculum of curriculums) {
    await prisma.curriculum.create({
      data: {
        userId,
        name: curriculum.name,
        description: curriculum.description,
        color: curriculum.color || "#14b8a6",
        icon: curriculum.icon,
        status: curriculum.status || "active",
        startDate: curriculum.startDate ? new Date(curriculum.startDate) : new Date(),
        weeklyHourGoal: curriculum.weeklyHourGoal,
        budget: curriculum.budget,
        phases: {
          create: (curriculum.phases || []).map((phase) => ({
            name: phase.name,
            phaseNumber: phase.phaseNumber,
            description: phase.description || "",
            status: phase.status || "not_started",
            weekStart: phase.weekStart || 1,
            weekEnd: phase.weekEnd || 4,
            estimatedHours: phase.estimatedHours || 0,
            checkpoint: phase.checkpoint,
            topics: {
              create: (phase.topics || []).map((topic) => ({
                name: topic.name,
                courseName: topic.courseName,
                resourceUrl: topic.resourceUrl,
                estimatedHours: topic.estimatedHours,
                cost: topic.cost,
                completed: topic.completed || false,
                sortOrder: topic.sortOrder || 0,
              })),
            },
            timeLogs: {
              create: (phase.timeLogs || []).map((log) => ({
                curriculumId: 0, // Will be set after creation
                date: new Date(log.date),
                minutes: log.minutes,
                description: log.description,
              })),
            },
            notes: {
              create: (phase.notes || []).map((note) => ({
                content: note.content,
              })),
            },
          })),
        },
      },
    });
  }
}

export async function updateWeeklyDaysGoal(goal: number) {
  const userId = await requireAuth();

  if (!Number.isInteger(goal) || goal < 0 || goal > 7) {
    throw new Error("Goal must be between 0 and 7");
  }

  await prisma.user.update({
    where: { id: userId },
    data: { weeklyDaysGoal: goal },
  });

  revalidatePath("/");
  revalidatePath("/learning");
}
