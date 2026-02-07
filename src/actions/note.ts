"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { noteSchema } from "@/lib/validations";

export async function createNote(phaseId: number, curriculumId: number, formData: FormData) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  const raw = Object.fromEntries(formData);
  const parsed = noteSchema.parse(raw);

  await prisma.note.create({
    data: {
      phaseId,
      content: parsed.content,
    },
  });

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}

export async function updateNote(noteId: number, phaseId: number, curriculumId: number, formData: FormData) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  const raw = Object.fromEntries(formData);
  const parsed = noteSchema.parse(raw);

  await prisma.note.updateMany({
    where: { id: noteId, phaseId },
    data: { content: parsed.content },
  });

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}

export async function deleteNote(noteId: number, phaseId: number, curriculumId: number) {
  const userId = await requireAuth();

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId },
  });
  if (!curriculum) throw new Error("Not authorized");

  await prisma.note.deleteMany({
    where: { id: noteId, phaseId },
  });

  revalidatePath(`/curriculum/${curriculumId}/phase/${phaseId}`);
}
