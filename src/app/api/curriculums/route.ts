import { requireUser } from "@/lib/api/auth";
import { handleApiError, ok, created } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { createCurriculum, listCurriculums } from "@/lib/learning/curriculum-service";
import { curriculumCreateSchema } from "@/lib/learning/validation";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request, "learning:read");
    return ok({ curriculums: await listCurriculums(user.id) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request, "learning:write");
    const body = await parseJsonBody(request, curriculumCreateSchema);
    return created({ curriculum: await createCurriculum(user.id, body) });
  } catch (error) {
    return handleApiError(error);
  }
}
