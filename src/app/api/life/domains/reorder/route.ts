import { lifeRoute } from "@/lib/life/http";
import { parseJsonBody } from "@/lib/api/validation";
import { reorderDomains } from "@/lib/life/domains";
import { domainReorderSchema } from "@/lib/life/validation";

export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, domainReorderSchema);
  return { items: await reorderDomains(actor, input.domainIds) };
});
