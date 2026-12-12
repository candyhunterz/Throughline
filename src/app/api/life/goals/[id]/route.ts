import { lifeRoute, idParam, writeResponse } from "@/lib/life/http";
import { expectedVersionFromHeaders, rejectEmptyPatch } from "@/lib/api/validation";
import { deleteGoal, getGoal, updateGoal } from "@/lib/life/threads";
import { goalPatchSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, params }) => ({ goal: await getGoal(actor, idParam(params)) }));

export const PATCH = lifeRoute("life:write", async ({ actor, params, request, parseBody }) => {
  const input = await parseBody(goalPatchSchema);
  rejectEmptyPatch(input);
  input.expectedVersion ??= expectedVersionFromHeaders(request);
  return writeResponse(await updateGoal(actor, idParam(params), input));
});

export const DELETE = lifeRoute("life:write", ({ actor, params }) => deleteGoal(actor, idParam(params)));
