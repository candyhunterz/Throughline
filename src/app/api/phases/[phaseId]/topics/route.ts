import { requireUser } from "@/lib/api/auth";
import { created, handleApiError } from "@/lib/api/response";
import { parseId, parseJsonBody } from "@/lib/api/validation";
import { createTopic } from "@/lib/learning/topic-service";
import { topicCreateSchema } from "@/lib/learning/validation";

type Context = { params: Promise<{ phaseId: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireUser(request, "learning:write");
    const { phaseId } = await context.params;
    const body = await parseJsonBody(request, topicCreateSchema);
    return created({ topic: await createTopic(user.id, parseId(phaseId, "phase id"), body) });
  } catch (error) {
    return handleApiError(error);
  }
}
