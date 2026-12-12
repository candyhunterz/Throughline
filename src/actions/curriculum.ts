"use server";

import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { curriculumSchema } from "@/lib/validations";

export async function createCurriculum(formData: FormData) {
  const userId = await requireAuth();

  const raw = Object.fromEntries(formData);
  const parsed = curriculumSchema.parse({
    ...raw,
    startDate: raw.startDate || undefined,
    weeklyHourGoal: raw.weeklyHourGoal || undefined,
    budget: raw.budget || undefined,
    icon: raw.icon || undefined,
  });

  const curriculum = await prisma.curriculum.create({
    data: {
      ...parsed,
      userId,
      startDate: parsed.startDate ?? new Date(),
    },
  });

  revalidatePath("/");
  revalidatePath("/learning");
  return { id: curriculum.id };
}

export async function createCurriculumFromTemplate(templateData: {
  name: string;
  description: string;
  color: string;
  icon: string;
  weeklyHourGoal: number;
  budget: number;
  phases: {
    name: string;
    phaseNumber: number;
    description: string;
    weekStart: number;
    weekEnd: number;
    estimatedHours: number;
    checkpoint: string;
    topics: {
      name: string;
      courseName: string;
      resourceUrl?: string;
      estimatedHours: number;
      cost: number;
      sortOrder: number;
    }[];
  }[];
}) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.create({
    data: {
      userId,
      name: templateData.name,
      description: templateData.description,
      color: templateData.color,
      icon: templateData.icon,
      status: "active",
      startDate: new Date(),
      weeklyHourGoal: templateData.weeklyHourGoal,
      budget: templateData.budget,
      phases: {
        create: templateData.phases.map((phase) => ({
          name: phase.name,
          phaseNumber: phase.phaseNumber,
          description: phase.description,
          weekStart: phase.weekStart,
          weekEnd: phase.weekEnd,
          estimatedHours: phase.estimatedHours,
          checkpoint: phase.checkpoint,
          topics: {
            create: phase.topics.map((topic) => ({
              name: topic.name,
              courseName: topic.courseName,
              resourceUrl: topic.resourceUrl,
              estimatedHours: topic.estimatedHours,
              cost: topic.cost,
              sortOrder: topic.sortOrder,
            })),
          },
        })),
      },
    },
  });

  revalidatePath("/");
  revalidatePath("/learning");
  return { id: curriculum.id };
}

export async function updateCurriculum(id: number, formData: FormData) {
  const userId = await requireAuth();

  const raw = Object.fromEntries(formData);
  const parsed = curriculumSchema.partial().parse({
    ...raw,
    startDate: raw.startDate || undefined,
    weeklyHourGoal: raw.weeklyHourGoal || undefined,
    budget: raw.budget || undefined,
    icon: raw.icon || undefined,
  });

  await prisma.curriculum.updateMany({
    where: { id, userId },
    data: parsed,
  });

  revalidatePath(`/curriculum/${id}`);
  revalidatePath("/");
  revalidatePath("/learning");
}

export async function updateCurriculumStatus(id: number, status: string) {
  const userId = await requireAuth();

  await prisma.curriculum.updateMany({
    where: { id, userId },
    data: { status },
  });

  revalidatePath(`/curriculum/${id}`);
  revalidatePath("/");
  revalidatePath("/learning");
}

export async function deleteCurriculum(id: number) {
  const userId = await requireAuth();

  await prisma.curriculum.deleteMany({
    where: { id, userId },
  });

  revalidatePath("/");
  revalidatePath("/learning");
}

export async function toggleFriendVisibility(curriculumId: number) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
    select: { friendVisible: true },
  });

  if (!curriculum) throw new Error("Curriculum not found");

  await prisma.curriculum.updateMany({
    where: { id: curriculumId, userId },
    data: { friendVisible: !curriculum.friendVisible },
  });

  revalidatePath(`/curriculum/${curriculumId}`);
  revalidatePath("/");
  revalidatePath("/learning");
}

export async function toggleShareLink(curriculumId: number): Promise<{ shareToken: string | null }> {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
    select: { shareToken: true },
  });

  if (!curriculum) throw new Error("Curriculum not found");

  const newToken = curriculum.shareToken ? null : crypto.randomUUID();

  await prisma.curriculum.updateMany({
    where: { id: curriculumId, userId },
    data: { shareToken: newToken },
  });

  revalidatePath(`/curriculum/${curriculumId}`);
  return { shareToken: newToken };
}
