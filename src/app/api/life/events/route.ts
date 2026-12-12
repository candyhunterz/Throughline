import { lifeRoute, writeResponse, cuidParam, enumParam } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, parsePageParams } from "@/lib/api/validation";
import { EVENT_TIMEFRAMES, EVENT_TYPES } from "@/lib/life/constants";
import { createEvent, listEvents } from "@/lib/life/records";
import { eventCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, searchParams, dateParam }) =>
  listEvents(
    actor,
    {
      timeframe: enumParam(searchParams, "timeframe", EVENT_TIMEFRAMES),
      eventType: enumParam(searchParams, "eventType", EVENT_TYPES),
      threadId: cuidParam(searchParams, "threadId"),
      domainId: cuidParam(searchParams, "domainId"),
      from: await dateParam("from"),
      to: await dateParam("to", "end"),
    },
    parsePageParams(searchParams),
  ),
);

export const POST = lifeRoute("life:write", async ({ actor, request, parseBody }) => {
  const input = await parseBody(eventCreateSchema);
  return writeResponse(await createEvent(actor, input, idempotencyKeyFromHeaders(request)));
});
