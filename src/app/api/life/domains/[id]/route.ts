import { lifeRoute, idParam } from "@/lib/life/http";
import { expectedVersionFromHeaders, parseJsonBody, rejectEmptyPatch } from "@/lib/api/validation";
import { deleteDomain, getDomain, updateDomain } from "@/lib/life/domains";
import { domainPatchSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, params }) => ({ domain: await getDomain(actor, idParam(params)) }));

export const PATCH = lifeRoute("life:write", async ({ actor, params, request }) => {
  const input = await parseJsonBody(request, domainPatchSchema);
  rejectEmptyPatch(input);
  input.expectedVersion ??= expectedVersionFromHeaders(request);
  return { domain: await updateDomain(actor, idParam(params), input) };
});

export const DELETE = lifeRoute("life:write", ({ actor, params }) => deleteDomain(actor, idParam(params)));
