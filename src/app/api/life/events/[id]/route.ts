import { lifeRoute, idParam, writeResponse } from "@/lib/life/http";
import { expectedVersionFromHeaders, parseJsonBody, rejectEmptyPatch } from "@/lib/api/validation";
import { deleteEvent, getEvent, updateEvent } from "@/lib/life/records";
import { eventPatchSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, params }) => ({ event: await getEvent(actor, idParam(params)) }));

export const PATCH = lifeRoute("life:write", async ({ actor, params, request }) => {
  const input = await parseJsonBody(request, eventPatchSchema);
  rejectEmptyPatch(input);
  input.expectedVersion ??= expectedVersionFromHeaders(request);
  return writeResponse(await updateEvent(actor, idParam(params), input));
});

export const DELETE = lifeRoute("life:write", ({ actor, params }) => deleteEvent(actor, idParam(params)));
