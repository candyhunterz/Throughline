import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { getAgentContext } from "@/lib/learning/agent-context-service";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request, "learning:read");
    return ok(await getAgentContext(user));
  } catch (error) {
    return handleApiError(error);
  }
}
