import { lifeRoute, idParam, writeResponse } from "@/lib/life/http";
import { idempotencyKeyFromHeaders } from "@/lib/api/validation";
import { observeGoal } from "@/lib/life/threads";
import { goalObservationSchema } from "@/lib/life/validation";

/**
 * Records a progress observation; a numeric value becomes the goal's current value.
 * Retry-safe with an Idempotency-Key header or idempotencyKey in the body.
 */
export const POST = lifeRoute("life:write", async ({ actor, params, request, parseBody }) => {
  const input = await parseBody(goalObservationSchema);
  return writeResponse(await observeGoal(actor, idParam(params), input, idempotencyKeyFromHeaders(request)));
});
