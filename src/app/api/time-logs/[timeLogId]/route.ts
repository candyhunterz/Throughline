import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { parseId } from "@/lib/api/validation";
import { deleteTimeLog } from "@/lib/learning/time-log-service";

type Context = { params: Promise<{ timeLogId: string }> };

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireUser(_request, "learning:write");
    const { timeLogId } = await context.params;
    return ok(await deleteTimeLog(user.id, parseId(timeLogId, "time log id")));
  } catch (error) {
    return handleApiError(error);
  }
}
