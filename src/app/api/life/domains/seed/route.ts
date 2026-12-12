import { lifeRoute } from "@/lib/life/http";
import { seedStarterDomains } from "@/lib/life/domains";
import { domainSeedSchema } from "@/lib/life/validation";

/** Adds the starter domain suggestions the person picked (or all of them). */
export const POST = lifeRoute("life:write", async ({ actor, parseBody }) => {
  const input = await parseBody(domainSeedSchema);
  return { items: await seedStarterDomains(actor, input.names) };
});
