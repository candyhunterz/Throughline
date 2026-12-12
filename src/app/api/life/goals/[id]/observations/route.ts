import { NextResponse } from "next/server";
import { lifeRoute, idParam } from "@/lib/life/http";
import { parseJsonBody } from "@/lib/api/validation";
import { addGoalObservation } from "@/lib/life/threads";
import { goalObservationSchema } from "@/lib/life/validation";

/** Records a progress observation; a numeric value becomes the goal's current value. */
export const POST = lifeRoute("life:write", async ({ actor, params, request }) => {
  const input = await parseJsonBody(request, goalObservationSchema);
  return NextResponse.json({ goal: await addGoalObservation(actor, idParam(params), input) }, { status: 201 });
});
