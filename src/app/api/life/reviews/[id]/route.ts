import { lifeRoute, idParam } from "@/lib/life/http";
import { expectedVersionFromHeaders, parseJsonBody, rejectEmptyPatch } from "@/lib/api/validation";
import { deleteReview, getReview, updateReview } from "@/lib/life/records";
import { reviewPatchSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, params }) => ({ review: await getReview(actor, idParam(params)) }));

export const PATCH = lifeRoute("life:reviews", async ({ actor, params, request }) => {
  const input = await parseJsonBody(request, reviewPatchSchema, { maxBytes: 512 * 1024 });
  rejectEmptyPatch(input);
  input.expectedVersion ??= expectedVersionFromHeaders(request);
  return { review: await updateReview(actor, idParam(params), input) };
});

export const DELETE = lifeRoute("life:reviews", ({ actor, params }) => deleteReview(actor, idParam(params)));
