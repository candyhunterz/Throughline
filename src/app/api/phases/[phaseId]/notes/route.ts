import { requireUser } from "@/lib/api/auth";
import { created, handleApiError, ok } from "@/lib/api/response";
import { parseId, parseJsonBody } from "@/lib/api/validation";
import { createNote, listNotes } from "@/lib/learning/note-service";
import { noteCreateSchema } from "@/lib/learning/validation";

type Context = { params: Promise<{ phaseId: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await requireUser(_request, "learning:read");
    const { phaseId } = await context.params;
    return ok({ notes: await listNotes(user.id, parseId(phaseId, "phase id")) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireUser(request, "learning:write");
    const { phaseId } = await context.params;
    const body = await parseJsonBody(request, noteCreateSchema);
    return created({ note: await createNote(user.id, parseId(phaseId, "phase id"), body) });
  } catch (error) {
    return handleApiError(error);
  }
}
