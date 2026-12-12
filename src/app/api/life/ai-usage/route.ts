import { lifeRoute, enumParam } from "@/lib/life/http";
import { validationError } from "@/lib/api/errors";
import { optionalDateParam } from "@/lib/api/validation";
import { REVIEW_PERIODS } from "@/lib/life/constants";
import { getUserTimeZone } from "@/lib/life/common";
import { getAiUsage } from "@/lib/life/insights";
import { parseAnchor, periodBounds } from "@/lib/life/time";

/** ?period=monthly&date=2026-05-01, or ?from=ISO&to=ISO. Defaults to the current month. */
export const GET = lifeRoute("life:read", async ({ actor, searchParams }) => {
  const from = optionalDateParam(searchParams.get("from"), "from");
  const to = optionalDateParam(searchParams.get("to"), "to");
  if (from && to) {
    if (to <= from) throw validationError("to must be after from");
    return getAiUsage(actor, { start: from, end: to });
  }
  const timeZone = await getUserTimeZone(actor.userId);
  const period = enumParam(searchParams, "period", REVIEW_PERIODS) ?? "monthly";
  let anchor: Date;
  try {
    anchor = parseAnchor(searchParams.get("date"), timeZone);
  } catch {
    throw validationError("Invalid date");
  }
  return getAiUsage(actor, periodBounds(period, anchor, timeZone));
});
