"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";

export async function duplicateCurriculum(id: number): Promise<{ id: number }> {
  const userId = await requireAuth();

  const original = await prisma.curriculum.findFirst({
    where: { id, userId },
    include: {
      phases: {
        orderBy: { phaseNumber: "asc" },
        include: {
          topics: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });

  if (!original) {
    throw new Error("Curriculum not found");
  }

  const copy = await prisma.curriculum.create({
    data: {
      userId,
      name: `${original.name} (Copy)`,
      description: original.description,
      color: original.color,
      icon: original.icon,
      status: "active",
      startDate: new Date(),
      weeklyHourGoal: original.weeklyHourGoal,
      budget: original.budget,
      phases: {
        create: original.phases.map((phase) => ({
          name: phase.name,
          phaseNumber: phase.phaseNumber,
          description: phase.description,
          status: "not_started",
          weekStart: phase.weekStart,
          weekEnd: phase.weekEnd,
          estimatedHours: phase.estimatedHours,
          checkpoint: phase.checkpoint,
          dependencies: phase.dependencies,
          topics: {
            create: phase.topics.map((topic) => ({
              name: topic.name,
              courseName: topic.courseName,
              resourceUrl: topic.resourceUrl,
              estimatedHours: topic.estimatedHours,
              cost: topic.cost,
              completed: false,
              sortOrder: topic.sortOrder,
              tags: topic.tags,
            })),
          },
        })),
      },
    },
  });

  revalidatePath("/");
  revalidatePath("/learning");
  return { id: copy.id };
}
