import { lifeRoute, writeResponse, cuidParam, enumParam } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, optionalDateParam, parseJsonBody, parsePageParams } from "@/lib/api/validation";
import { ACTIVITY_CLASSIFICATIONS } from "@/lib/life/constants";
import { createActivity, listActivities } from "@/lib/life/records";
import { activityCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", ({ actor, searchParams }) =>
  listActivities(
    actor,
    {
      threadId: cuidParam(searchParams, "threadId"),
      classification: enumParam(searchParams, "classification", ACTIVITY_CLASSIFICATIONS),
      from: optionalDateParam(searchParams.get("from"), "from"),
      to: optionalDateParam(searchParams.get("to"), "to"),
    },
    parsePageParams(searchParams),
  ),
);

export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, activityCreateSchema);
  return writeResponse(await createActivity(actor, input, idempotencyKeyFromHeaders(request)));
});
