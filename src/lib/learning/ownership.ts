import { prisma } from "@/lib/prisma";
import { notFound, validationError } from "@/lib/api/errors";

export async function getCurriculumForUser(curriculumId: number, userId: string) {
  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw notFound("Curriculum not found");
  return curriculum;
}

export async function getPhaseForUser(phaseId: number, userId: string) {
  const phase = await prisma.phase.findFirst({
    where: { id: phaseId, curriculum: { userId } },
    include: { curriculum: true },
  });
  if (!phase) throw notFound("Phase not found");
  return phase;
}

export async function getTopicForUser(topicId: number, userId: string) {
  const topic = await prisma.topic.findFirst({
    where: { id: topicId, phase: { curriculum: { userId } } },
    include: { phase: { include: { curriculum: true } } },
  });
  if (!topic) throw notFound("Topic not found");
  return topic;
}

export async function getNoteForUser(noteId: number, userId: string) {
  const note = await prisma.note.findFirst({
    where: { id: noteId, phase: { curriculum: { userId } } },
    include: { phase: { include: { curriculum: true } } },
  });
  if (!note) throw notFound("Note not found");
  return note;
}

export async function getTimeLogForUser(timeLogId: number, userId: string) {
  const timeLog = await prisma.timeLog.findFirst({
    where: { id: timeLogId, curriculum: { userId } },
    include: { curriculum: true, phase: true },
  });
  if (!timeLog) throw notFound("Time log not found");
  return timeLog;
}

export async function assertPhaseBelongsToCurriculum(phaseId: number, curriculumId: number) {
  const phase = await prisma.phase.findFirst({
    where: { id: phaseId, curriculumId },
  });
  if (!phase) {
    throw validationError("Phase does not belong to curriculum");
  }
  return phase;
}

