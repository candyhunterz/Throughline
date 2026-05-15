import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { parseId, parseJsonBody } from "@/lib/api/validation";
import { setTopicComplete } from "@/lib/learning/topic-service";
import { topicCompleteSchema } from "@/lib/learning/validation";

type Context = { params: Promise<{ topicId: string }> };

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireUser(request, "learning:write");
    const { topicId } = await context.params;
    const body = await parseJsonBody(request, topicCompleteSchema);
    return ok(await setTopicComplete(user.id, parseId(topicId, "topic id"), body));
  } catch (error) {
    return handleApiError(error);
  }
}
