import { lifeRoute, writeResponse, cuidParam, enumParam } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, parsePageParams } from "@/lib/api/validation";
import { ACTIVITY_CLASSIFICATIONS } from "@/lib/life/constants";
import { createActivity, listActivities } from "@/lib/life/records";
import { activityCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, searchParams, dateParam }) =>
  listActivities(
    actor,
    {
      threadId: cuidParam(searchParams, "threadId"),
      classification: enumParam(searchParams, "classification", ACTIVITY_CLASSIFICATIONS),
      from: await dateParam("from"),
      to: await dateParam("to", "end"),
    },
    parsePageParams(searchParams),
  ),
);

export const POST = lifeRoute("life:write", async ({ actor, request, parseBody }) => {
  const input = await parseBody(activityCreateSchema);
  return writeResponse(await createActivity(actor, input, idempotencyKeyFromHeaders(request)));
});
