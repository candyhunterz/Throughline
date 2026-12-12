import { lifeRoute, idParam, writeResponse } from "@/lib/life/http";
import { idempotencyKeyFromHeaders } from "@/lib/api/validation";
import { createGoal, getThread, listGoals } from "@/lib/life/threads";
import { goalCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, params }) => {
  const threadId = idParam(params);
  await getThread(actor, threadId);
  return { items: await listGoals(actor, threadId) };
});

export const POST = lifeRoute("life:write", async ({ actor, params, request, parseBody }) => {
  const input = await parseBody(goalCreateSchema);
  return writeResponse(await createGoal(actor, idParam(params), input, idempotencyKeyFromHeaders(request)));
});
