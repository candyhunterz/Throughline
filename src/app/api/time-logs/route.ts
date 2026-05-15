import { requireUser } from "@/lib/api/auth";
import { created, handleApiError, ok } from "@/lib/api/response";
import { optionalDateParam, parseId, parseJsonBody } from "@/lib/api/validation";
import { createTimeLog, listTimeLogs } from "@/lib/learning/time-log-service";
import { timeLogCreateSchema } from "@/lib/learning/validation";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request, "learning:read");
    const params = new URL(request.url).searchParams;
    return ok({
      timeLogs: await listTimeLogs(user.id, {
        curriculumId: params.get("curriculumId") ? parseId(params.get("curriculumId") ?? undefined, "curriculum id") : undefined,
        phaseId: params.get("phaseId") ? parseId(params.get("phaseId") ?? undefined, "phase id") : undefined,
        from: optionalDateParam(params.get("from"), "from"),
        to: optionalDateParam(params.get("to"), "to"),
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request, "learning:write");
    const body = await parseJsonBody(request, timeLogCreateSchema);
    return created({ timeLog: await createTimeLog(user.id, body) });
  } catch (error) {
    return handleApiError(error);
  }
}
