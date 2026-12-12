import { NextResponse } from "next/server";
import { lifeRoute, boolParam } from "@/lib/life/http";
import { parseJsonBody } from "@/lib/api/validation";
import { createDomain, listDomains } from "@/lib/life/domains";
import { domainCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor, searchParams }) => ({
  items: await listDomains(actor, { includeArchived: boolParam(searchParams, "includeArchived") }),
}));

export const POST = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, domainCreateSchema);
  return NextResponse.json({ domain: await createDomain(actor, input) }, { status: 201 });
});
