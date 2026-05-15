import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok } from "@/lib/api/response";
import { parseId, parseJsonBody, rejectEmptyPatch } from "@/lib/api/validation";
import { archiveCurriculum, getCurriculumDetail, updateCurriculum } from "@/lib/learning/curriculum-service";
import { curriculumPatchSchema } from "@/lib/learning/validation";
import { notFound } from "@/lib/api/errors";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await requireUser(_request, "learning:read");
    const { id } = await context.params;
    const curriculum = await getCurriculumDetail(user.id, parseId(id, "curriculum id"));
    if (!curriculum) throw notFound("Curriculum not found");
    return ok({ curriculum });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser(request, "learning:write");
    const { id } = await context.params;
    const body = await parseJsonBody(request, curriculumPatchSchema);
    rejectEmptyPatch(body);
    return ok({ curriculum: await updateCurriculum(user.id, parseId(id, "curriculum id"), body) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireUser(_request, "learning:write");
    const { id } = await context.params;
    return ok(await archiveCurriculum(user.id, parseId(id, "curriculum id")));
  } catch (error) {
    return handleApiError(error);
  }
}
