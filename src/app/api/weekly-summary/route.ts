import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { optionalDateParam } from "@/lib/api/validation";
import { getWeeklySummary } from "@/lib/learning/weekly-summary-service";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request, "learning:read");
    const weekStart = optionalDateParam(new URL(request.url).searchParams.get("weekStart"), "weekStart");
    return ok(await getWeeklySummary(user.id, weekStart));
  } catch (error) {
    return handleApiError(error);
  }
}
