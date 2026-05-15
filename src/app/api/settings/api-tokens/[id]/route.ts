import { requireSessionUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { revokeApiToken } from "@/lib/learning/api-token-service";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    return ok(await revokeApiToken(user.id, id));
  } catch (error) {
    return handleApiError(error);
  }
}

