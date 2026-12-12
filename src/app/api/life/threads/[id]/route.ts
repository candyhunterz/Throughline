import { lifeRoute, idParam, writeResponse } from "@/lib/life/http";
import { expectedVersionFromHeaders, rejectEmptyPatch } from "@/lib/api/validation";
import { deleteThread, getThreadDetail, updateThread } from "@/lib/life/threads";
import { threadPatchSchema } from "@/lib/life/validation";

/** The thread with its goals, outcomes, activities, events, reflections and change history. */
export const GET = lifeRoute("life:read", ({ actor, params }) => getThreadDetail(actor, idParam(params)));

export const PATCH = lifeRoute("life:write", async ({ actor, params, request, parseBody }) => {
  const input = await parseBody(threadPatchSchema);
  rejectEmptyPatch(input);
  input.expectedVersion ??= expectedVersionFromHeaders(request);
  return writeResponse(await updateThread(actor, idParam(params), input));
});

export const DELETE = lifeRoute("life:write", ({ actor, params }) => deleteThread(actor, idParam(params)));
