import { lifeRoute, cuidParam, enumParam, listParam, intParam, boolParam } from "@/lib/life/http";
import { validationError } from "@/lib/api/errors";
import { EVENT_TYPES } from "@/lib/life/constants";
import { getTimeline, TIMELINE_KINDS } from "@/lib/life/insights";

/** ?year=2025&domainId=&threadId=&kind=outcome,event&eventType=travel&includeFuture=true&limit=50&cursor= */
export const GET = lifeRoute("life:read", ({ actor, searchParams }) => {
  const cursor = searchParams.get("cursor") ?? undefined;
  if (cursor && !/^[A-Za-z0-9_-]{1,400}$/.test(cursor)) throw validationError("Invalid cursor");
  return getTimeline(
    actor,
    {
      year: intParam(searchParams, "year", 1900, 2200),
      domainId: cuidParam(searchParams, "domainId"),
      threadId: cuidParam(searchParams, "threadId"),
      kinds: listParam(searchParams, "kind", TIMELINE_KINDS),
      eventType: enumParam(searchParams, "eventType", EVENT_TYPES),
      includeFuture: boolParam(searchParams, "includeFuture"),
    },
    { limit: intParam(searchParams, "limit", 1, 100) ?? 50, cursor },
  );
});
