import { lifeRoute, intParam } from "@/lib/life/http";
import { optionalDateParam } from "@/lib/api/validation";
import { decodeChangeCursor, getLifeContext } from "@/lib/life/context";

/**
 * Compact, categorised context for agents. ?windowDays=30&limit=20&since=ISO
 * Continue the change feed with &changesCursor=<changesSince.nextCursor>; it wins over since.
 */
export const GET = lifeRoute("life:read", ({ actor, apiUser, searchParams }) => {
  const changesCursor = searchParams.get("changesCursor") ?? undefined;
  if (changesCursor !== undefined) decodeChangeCursor(changesCursor);
  return getLifeContext(actor, apiUser, {
    windowDays: intParam(searchParams, "windowDays", 1, 365) ?? 30,
    limit: intParam(searchParams, "limit", 1, 100) ?? 20,
    since: optionalDateParam(searchParams.get("since"), "since"),
    changesCursor,
  });
});
