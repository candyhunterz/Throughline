import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { parseId, parseJsonBody, rejectEmptyPatch } from "@/lib/api/validation";
import { deletePhase, updatePhase } from "@/lib/learning/phase-service";
import { phasePatchSchema } from "@/lib/learning/validation";

type Context = { params: Promise<{ phaseId: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser(request, "learning:write");
    const { phaseId } = await context.params;
    const body = await parseJsonBody(request, phasePatchSchema);
    rejectEmptyPatch(body);
    return ok({ phase: await updatePhase(user.id, parseId(phaseId, "phase id"), body) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireUser(_request, "learning:write");
    const { phaseId } = await context.params;
    return ok(await deletePhase(user.id, parseId(phaseId, "phase id")));
  } catch (error) {
    return handleApiError(error);
  }
}
