import { lifeRoute, writeResponse, cuidParam, enumParam } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, parsePageParams } from "@/lib/api/validation";
import { REFLECTION_STATUSES } from "@/lib/life/constants";
import { createReflection, listReflections } from "@/lib/life/records";
import { reflectionCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, searchParams, dateParam }) =>
  listReflections(
    actor,
    {
      threadId: cuidParam(searchParams, "threadId"),
      domainId: cuidParam(searchParams, "domainId"),
      authorType: enumParam(searchParams, "authorType", ["user", "agent"] as const),
      status: enumParam(searchParams, "status", REFLECTION_STATUSES),
      from: await dateParam("from"),
      to: await dateParam("to", "end"),
    },
    parsePageParams(searchParams),
  ),
);

export const POST = lifeRoute("life:write", async ({ actor, request, parseBody }) => {
  const input = await parseBody(reflectionCreateSchema);
  return writeResponse(await createReflection(actor, input, idempotencyKeyFromHeaders(request)));
});
