import { lifeRoute, idParam } from "@/lib/life/http";
import { expectedVersionFromHeaders, parseJsonBody, rejectEmptyPatch } from "@/lib/api/validation";
import { deleteReflection, getReflection, updateReflection } from "@/lib/life/records";
import { reflectionPatchSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, params }) => ({ reflection: await getReflection(actor, idParam(params)) }));

export const PATCH = lifeRoute("life:write", async ({ actor, params, request }) => {
  const input = await parseJsonBody(request, reflectionPatchSchema);
  rejectEmptyPatch(input);
  input.expectedVersion ??= expectedVersionFromHeaders(request);
  return { reflection: await updateReflection(actor, idParam(params), input) };
});

export const DELETE = lifeRoute("life:write", ({ actor, params }) => deleteReflection(actor, idParam(params)));
