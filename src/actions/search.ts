"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";

export type SearchResult = {
  type: "curriculum" | "phase" | "topic" | "note";
  title: string;
  subtitle: string;
  href: string;
};

export async function getTimerCurriculums() {
  const userId = await requireAuth();

  const curriculums = await prisma.curriculum.findMany({
    where: { userId, status: { not: "archived" } },
    select: {
      id: true,
      name: true,
      icon: true,
      phases: {
        select: { id: true, name: true, phaseNumber: true },
        orderBy: { phaseNumber: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return curriculums;
}

export async function globalSearch(query: string): Promise<SearchResult[]> {
  const userId = await requireAuth();

  if (!query || query.trim().length < 2) {
    return [];
  }

  const trimmed = query.trim();

  const [curriculums, phases, topics, notes] = await Promise.all([
    prisma.curriculum.findMany({
      where: {
        userId,
        OR: [
          { name: { contains: trimmed, mode: "insensitive" } },
          { description: { contains: trimmed, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true, description: true },
      take: 5,
    }),
    prisma.phase.findMany({
      where: {
        curriculum: { userId },
        OR: [
          { name: { contains: trimmed, mode: "insensitive" } },
          { description: { contains: trimmed, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        name: true,
        description: true,
        curriculumId: true,
        curriculum: { select: { name: true } },
      },
      take: 5,
    }),
    prisma.topic.findMany({
      where: {
        phase: { curriculum: { userId } },
        OR: [
          { name: { contains: trimmed, mode: "insensitive" } },
          { courseName: { contains: trimmed, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        name: true,
        courseName: true,
        phaseId: true,
        phase: {
          select: {
            curriculumId: true,
            name: true,
          },
        },
      },
      take: 5,
    }),
    prisma.note.findMany({
      where: {
        phase: { curriculum: { userId } },
        content: { contains: trimmed, mode: "insensitive" },
      },
      select: {
        id: true,
        content: true,
        phaseId: true,
        phase: {
          select: {
            curriculumId: true,
            name: true,
          },
        },
      },
      take: 5,
    }),
  ]);

  const results: SearchResult[] = [];

  for (const c of curriculums) {
    results.push({
      type: "curriculum",
      title: c.name,
      subtitle: c.description ?? "Curriculum",
      href: `/curriculum/${c.id}`,
    });
  }

  for (const p of phases) {
    results.push({
      type: "phase",
      title: p.name,
      subtitle: p.curriculum.name,
      href: `/curriculum/${p.curriculumId}/phase/${p.id}`,
    });
  }

  for (const t of topics) {
    results.push({
      type: "topic",
      title: t.name,
      subtitle: t.courseName ?? t.phase.name,
      href: `/curriculum/${t.phase.curriculumId}/phase/${t.phaseId}`,
    });
  }

  for (const n of notes) {
    results.push({
      type: "note",
      title: n.content.length > 60 ? n.content.slice(0, 60) + "..." : n.content,
      subtitle: n.phase.name,
      href: `/curriculum/${n.phase.curriculumId}/phase/${n.phaseId}`,
    });
  }

  return results;
}
