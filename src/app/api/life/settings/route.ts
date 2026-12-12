import { lifeRoute } from "@/lib/life/http";
import { parseJsonBody } from "@/lib/api/validation";
import { readSettings, updateSettings } from "@/lib/life/settings";
import { lifeSettingsPatchSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", async ({ actor }) => ({ settings: await readSettings(actor) }));

/** Only the person, from a signed-in session, can change settings. Tokens get 403. */
export const PATCH = lifeRoute("life:write", async ({ actor, request }) => {
  const input = await parseJsonBody(request, lifeSettingsPatchSchema);
  return { settings: await updateSettings(actor, input) };
});
