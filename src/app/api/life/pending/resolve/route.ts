import { lifeRoute } from "@/lib/life/http";
import { parseJsonBody } from "@/lib/api/validation";
import { resolvePending } from "@/lib/life/pending";
import { resolveSchema } from "@/lib/life/validation";

/** Confirm, verify, correct, dismiss, accept or reject. Session only: tokens get 403. */
export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, resolveSchema);
  return resolvePending(actor, input);
});
