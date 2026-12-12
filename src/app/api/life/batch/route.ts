import { lifeRoute } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, parseJsonBody } from "@/lib/api/validation";
import { ingestBatch } from "@/lib/life/batch";
import { BATCH_MAX_BYTES, batchSchema } from "@/lib/life/validation";

/** Up to 100 outcomes, activities, events and reflections in one all-or-nothing transaction. */
export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, batchSchema, { maxBytes: BATCH_MAX_BYTES });
  return ingestBatch(actor, input, idempotencyKeyFromHeaders(request));
});
