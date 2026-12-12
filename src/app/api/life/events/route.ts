import { lifeRoute, writeResponse, cuidParam, enumParam } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, optionalDateParam, parseJsonBody, parsePageParams } from "@/lib/api/validation";
import { EVENT_TIMEFRAMES, EVENT_TYPES } from "@/lib/life/constants";
import { createEvent, listEvents } from "@/lib/life/records";
import { eventCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", ({ actor, searchParams }) =>
  listEvents(
    actor,
    {
      timeframe: enumParam(searchParams, "timeframe", EVENT_TIMEFRAMES),
      eventType: enumParam(searchParams, "eventType", EVENT_TYPES),
      threadId: cuidParam(searchParams, "threadId"),
      domainId: cuidParam(searchParams, "domainId"),
      from: optionalDateParam(searchParams.get("from"), "from"),
      to: optionalDateParam(searchParams.get("to"), "to"),
    },
    parsePageParams(searchParams),
  ),
);

export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, eventCreateSchema);
  return writeResponse(await createEvent(actor, input, idempotencyKeyFromHeaders(request)));
});
