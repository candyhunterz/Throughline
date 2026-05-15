import { prisma } from "@/lib/prisma";
import { getNoteForUser, getPhaseForUser } from "@/lib/learning/ownership";
import type { noteCreateSchema, notePatchSchema } from "@/lib/learning/validation";
import type { z } from "zod";

type NoteCreateInput = z.infer<typeof noteCreateSchema>;
type NotePatchInput = z.infer<typeof notePatchSchema>;

export async function createNote(userId: string, phaseId: number, data: NoteCreateInput) {
  await getPhaseForUser(phaseId, userId);
  return prisma.note.create({
    data: {
      phaseId,
      content: data.content,
    },
  });
}

export async function listNotes(userId: string, phaseId: number) {
  await getPhaseForUser(phaseId, userId);
  return prisma.note.findMany({
    where: { phaseId },
    orderBy: { createdAt: "desc" },
  });
}

export async function updateNote(userId: string, noteId: number, data: NotePatchInput) {
  await getNoteForUser(noteId, userId);
  return prisma.note.update({
    where: { id: noteId },
    data: { content: data.content },
  });
}

export async function deleteNote(userId: string, noteId: number) {
  await getNoteForUser(noteId, userId);
  await prisma.note.delete({ where: { id: noteId } });
  return { ok: true };
}

