import { requireUser } from "@/lib/api/auth";
import { created, handleApiError } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { importCurriculum } from "@/lib/learning/curriculum-import-service";
import { curriculumImportSchema } from "@/lib/learning/validation";

export async function POST(request: Request) {
  try {
    const user = await requireUser(request, "learning:write");
    const body = await parseJsonBody(request, curriculumImportSchema);
    return created({ curriculum: await importCurriculum(user.id, body) });
  } catch (error) {
    return handleApiError(error);
  }
}
