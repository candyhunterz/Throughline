import { requireAuth } from "@/lib/auth-helpers";
import { humanActor } from "@/lib/life/actor";
import { getLifeSettings } from "@/lib/life/common";

/** For server components: the signed-in person as a life actor, with their settings and time zone. */
export async function getLifeSession() {
  const userId = await requireAuth();
  const settings = await getLifeSettings(userId);
  return { userId, actor: humanActor(userId), settings, timeZone: settings.timeZone };
}
