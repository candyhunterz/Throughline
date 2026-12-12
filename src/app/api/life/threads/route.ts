import { lifeRoute, listParam, cuidParam, enumParam, textParam, boolParam, writeResponse } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, parseJsonBody, parsePageParams } from "@/lib/api/validation";
import { THREAD_STATUSES, THREAD_TYPES } from "@/lib/life/constants";
import { createThread, listThreads } from "@/lib/life/threads";
import { threadCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", ({ actor, searchParams }) =>
  listThreads(
    actor,
    {
      status: listParam(searchParams, "status", THREAD_STATUSES),
      domainId: cuidParam(searchParams, "domainId"),
      type: enumParam(searchParams, "type", THREAD_TYPES),
      q: textParam(searchParams, "q"),
      includeArchived: boolParam(searchParams, "includeArchived"),
    },
    parsePageParams(searchParams),
  ),
);

export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, threadCreateSchema);
  return writeResponse(await createThread(actor, input, idempotencyKeyFromHeaders(request)));
});
