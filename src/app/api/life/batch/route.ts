import { lifeRoute } from "@/lib/life/http";
import { idempotencyKeyFromHeaders } from "@/lib/api/validation";
import { ingestBatch } from "@/lib/life/batch";
import { BATCH_MAX_BYTES, batchSchema } from "@/lib/life/validation";

/** Up to 100 outcomes, activities, events and reflections in one all-or-nothing transaction. */
export const POST = lifeRoute("life:write", async ({ actor, request, parseBody }) => {
  const input = await parseBody(batchSchema, { maxBytes: BATCH_MAX_BYTES });
  return ingestBatch(actor, input, idempotencyKeyFromHeaders(request));
});
