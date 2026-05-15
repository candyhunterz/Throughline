import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { parseId, parseJsonBody } from "@/lib/api/validation";
import { deleteNote, updateNote } from "@/lib/learning/note-service";
import { notePatchSchema } from "@/lib/learning/validation";

type Context = { params: Promise<{ noteId: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser(request, "learning:write");
    const { noteId } = await context.params;
    const body = await parseJsonBody(request, notePatchSchema);
    return ok({ note: await updateNote(user.id, parseId(noteId, "note id"), body) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireUser(_request, "learning:write");
    const { noteId } = await context.params;
    return ok(await deleteNote(user.id, parseId(noteId, "note id")));
  } catch (error) {
    return handleApiError(error);
  }
}
