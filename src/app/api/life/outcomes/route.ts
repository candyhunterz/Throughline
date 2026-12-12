import { lifeRoute, listParam, cuidParam, enumParam, textParam, writeResponse } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, optionalDateParam, parseJsonBody, parsePageParams } from "@/lib/api/validation";
import { CONTRIBUTIONS, OUTCOME_CATEGORIES, OUTCOME_STATUSES } from "@/lib/life/constants";
import { createOutcome, listOutcomes } from "@/lib/life/outcomes";
import { outcomeCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", ({ actor, searchParams }) =>
  listOutcomes(
    actor,
    {
      status: listParam(searchParams, "status", OUTCOME_STATUSES),
      category: enumParam(searchParams, "category", OUTCOME_CATEGORIES),
      contribution: enumParam(searchParams, "contribution", CONTRIBUTIONS),
      threadId: cuidParam(searchParams, "threadId"),
      domainId: cuidParam(searchParams, "domainId"),
      from: optionalDateParam(searchParams.get("from"), "from"),
      to: optionalDateParam(searchParams.get("to"), "to"),
      q: textParam(searchParams, "q"),
    },
    parsePageParams(searchParams),
  ),
);

/**
 * Records an outcome. From an agent it is stored as "reported" until the person confirms it.
 * Send a dedupeKey so a second report of the same outcome adds a corroboration instead of a copy.
 */
export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, outcomeCreateSchema);
  return writeResponse(await createOutcome(actor, input, idempotencyKeyFromHeaders(request)));
});
