import { requireUser } from "@/lib/api/auth";
import { created, handleApiError } from "@/lib/api/response";
import { parseId, parseJsonBody } from "@/lib/api/validation";
import { createPhase } from "@/lib/learning/phase-service";
import { phaseCreateSchema } from "@/lib/learning/validation";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireUser(request, "learning:write");
    const { id } = await context.params;
    const body = await parseJsonBody(request, phaseCreateSchema);
    return created({ phase: await createPhase(user.id, parseId(id, "curriculum id"), body) });
  } catch (error) {
    return handleApiError(error);
  }
}
