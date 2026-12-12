import { lifeRoute, idParam } from "@/lib/life/http";
import { expectedVersionFromHeaders, rejectEmptyPatch } from "@/lib/api/validation";
import { deleteActivity, getActivity, updateActivity } from "@/lib/life/records";
import { activityPatchSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, params }) => ({ activity: await getActivity(actor, idParam(params)) }));

export const PATCH = lifeRoute("life:write", async ({ actor, params, request, parseBody }) => {
  const input = await parseBody(activityPatchSchema);
  rejectEmptyPatch(input);
  input.expectedVersion ??= expectedVersionFromHeaders(request);
  return { activity: await updateActivity(actor, idParam(params), input) };
});

export const DELETE = lifeRoute("life:write", ({ actor, params }) => deleteActivity(actor, idParam(params)));
