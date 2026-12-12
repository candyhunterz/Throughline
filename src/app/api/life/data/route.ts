import { z } from "zod";
import { lifeRoute } from "@/lib/life/http";
import { deleteAllLifeData } from "@/lib/life/data";

const schema = z.object({ confirm: z.string().max(100) });

/** Permanently deletes all life data and its history. Session only. Body: {"confirm": "delete my life data"} */
export const DELETE = lifeRoute("life:write", async ({ actor, parseBody }) => {
  const input = await parseBody(schema);
  return deleteAllLifeData(actor, input.confirm);
});
