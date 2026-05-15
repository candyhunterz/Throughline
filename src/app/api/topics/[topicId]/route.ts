import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { parseId, parseJsonBody, rejectEmptyPatch } from "@/lib/api/validation";
import { deleteTopic, updateTopic } from "@/lib/learning/topic-service";
import { topicPatchSchema } from "@/lib/learning/validation";

type Context = { params: Promise<{ topicId: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser(request, "learning:write");
    const { topicId } = await context.params;
    const body = await parseJsonBody(request, topicPatchSchema);
    rejectEmptyPatch(body);
    return ok({ topic: await updateTopic(user.id, parseId(topicId, "topic id"), body) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireUser(_request, "learning:write");
    const { topicId } = await context.params;
    return ok(await deleteTopic(user.id, parseId(topicId, "topic id")));
  } catch (error) {
    return handleApiError(error);
  }
}
