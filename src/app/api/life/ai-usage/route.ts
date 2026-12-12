import { lifeRoute, enumParam } from "@/lib/life/http";
import { validationError } from "@/lib/api/errors";
import { REVIEW_PERIODS } from "@/lib/life/constants";
import { getAiUsage } from "@/lib/life/insights";
import { parseAnchor, periodBounds } from "@/lib/life/time";

/** ?period=monthly&date=2026-05-01, or ?from=&to= (read in the person's time zone). Defaults to the current month. */
export const GET = lifeRoute("life:read", async ({ actor, searchParams, dateParam, timeZone: zoneOf }) => {
  const from = await dateParam("from");
  const to = await dateParam("to", "end");
  if (from && to) {
    if (to <= from) throw validationError("to must be after from");
    return getAiUsage(actor, { start: from, end: to });
  }
  const timeZone = await zoneOf();
  const period = enumParam(searchParams, "period", REVIEW_PERIODS) ?? "monthly";
  let anchor: Date;
  try {
    anchor = parseAnchor(searchParams.get("date"), timeZone);
  } catch {
    throw validationError("Invalid date");
  }
  return getAiUsage(actor, periodBounds(period, anchor, timeZone));
});
