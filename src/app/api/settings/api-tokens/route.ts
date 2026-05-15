import { requireSessionUser } from "@/lib/api/auth";
import { created, handleApiError, ok } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { createApiToken, listApiTokens } from "@/lib/learning/api-token-service";
import { apiTokenCreateSchema } from "@/lib/learning/validation";

export async function GET() {
  try {
    const user = await requireSessionUser();
    return ok({ apiTokens: await listApiTokens(user.id) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await parseJsonBody(request, apiTokenCreateSchema);
    return created(await createApiToken(user.id, body));
  } catch (error) {
    return handleApiError(error);
  }
}

