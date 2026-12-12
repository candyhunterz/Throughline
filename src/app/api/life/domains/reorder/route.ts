import { lifeRoute } from "@/lib/life/http";
import { reorderDomains } from "@/lib/life/domains";
import { domainReorderSchema } from "@/lib/life/validation";

export const POST = lifeRoute("life:write", async ({ actor, parseBody }) => {
  const input = await parseBody(domainReorderSchema);
  return { items: await reorderDomains(actor, input.domainIds) };
});
