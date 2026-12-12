import { NextResponse } from "next/server";
import { lifeRoute, idParam } from "@/lib/life/http";
import { parseJsonBody } from "@/lib/api/validation";
import { addEvidence } from "@/lib/life/outcomes";
import { evidenceCreateSchema } from "@/lib/life/validation";

export const POST = lifeRoute("life:write", async ({ actor, params, request }) => {
  const input = await parseJsonBody(request, evidenceCreateSchema);
  return NextResponse.json({ evidence: await addEvidence(actor, { outcomeId: idParam(params) }, input) }, { status: 201 });
});
