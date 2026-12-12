import { lifeRoute, writeResponse, cuidParam, enumParam } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, optionalDateParam, parseJsonBody, parsePageParams } from "@/lib/api/validation";
import { REFLECTION_STATUSES } from "@/lib/life/constants";
import { createReflection, listReflections } from "@/lib/life/records";
import { reflectionCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", ({ actor, searchParams }) =>
  listReflections(
    actor,
    {
      threadId: cuidParam(searchParams, "threadId"),
      domainId: cuidParam(searchParams, "domainId"),
      authorType: enumParam(searchParams, "authorType", ["user", "agent"] as const),
      status: enumParam(searchParams, "status", REFLECTION_STATUSES),
      from: optionalDateParam(searchParams.get("from"), "from"),
      to: optionalDateParam(searchParams.get("to"), "to"),
    },
    parsePageParams(searchParams),
  ),
);

export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, reflectionCreateSchema);
  return writeResponse(await createReflection(actor, input, idempotencyKeyFromHeaders(request)));
});
