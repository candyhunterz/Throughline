import { lifeRoute, idParam, writeResponse } from "@/lib/life/http";
import { idempotencyKeyFromHeaders } from "@/lib/api/validation";
import { postEvidence } from "@/lib/life/outcomes";
import { evidencePostSchema } from "@/lib/life/validation";

/** Adds evidence. Retry-safe with an Idempotency-Key header or idempotencyKey in the body. */
export const POST = lifeRoute("life:write", async ({ actor, params, request, parseBody }) => {
  const input = await parseBody(evidencePostSchema);
  return writeResponse(await postEvidence(actor, { outcomeId: idParam(params) }, input, idempotencyKeyFromHeaders(request)));
});
