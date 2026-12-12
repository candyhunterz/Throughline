import { NextResponse } from "next/server";
import { lifeRoute } from "@/lib/life/http";
import { exportLifeData } from "@/lib/life/data";

/** Downloads all life data as JSON. Session only. */
export const GET = lifeRoute("life:read", async ({ actor }) => {
  const data = await exportLifeData(actor);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="throughline-life-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
