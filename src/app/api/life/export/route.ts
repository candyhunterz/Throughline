import { NextResponse } from "next/server";
import { lifeRoute } from "@/lib/life/http";
import { exportLifeDataJson } from "@/lib/life/data";

/** Downloads all life data as JSON, streamed table by table. Session only. */
export const GET = lifeRoute("life:read", async ({ actor }) => {
  const chunks = exportLifeDataJson(actor);
  // Read the first chunk before answering, so a refused or failed export is a normal error response.
  const first = await chunks.next();
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      if (!first.done) controller.enqueue(encoder.encode(first.value));
    },
    async pull(controller) {
      try {
        const next = await chunks.next();
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(next.value));
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="throughline-life-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
