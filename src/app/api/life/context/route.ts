import { lifeRoute, intParam } from "@/lib/life/http";
import { optionalDateParam } from "@/lib/api/validation";
import { getLifeContext } from "@/lib/life/context";

/** Compact, categorised context for agents. ?windowDays=30&limit=20&since=ISO */
export const GET = lifeRoute("life:read", ({ actor, apiUser, searchParams }) =>
  getLifeContext(actor, apiUser, {
    windowDays: intParam(searchParams, "windowDays", 1, 365) ?? 30,
    limit: intParam(searchParams, "limit", 1, 100) ?? 20,
    since: optionalDateParam(searchParams.get("since"), "since"),
  }),
);
