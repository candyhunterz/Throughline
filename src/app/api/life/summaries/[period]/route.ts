import { lifeRoute } from "@/lib/life/http";
import { validationError } from "@/lib/api/errors";
import { REVIEW_PERIODS, type ReviewPeriod } from "@/lib/life/constants";
import { getUserTimeZone } from "@/lib/life/common";
import { getPeriodSummary } from "@/lib/life/insights";
import { parseAnchor } from "@/lib/life/time";

/**
 * GET /api/life/summaries/weekly|monthly|annual?date=2026-05-11
 * Period boundaries follow the person's configured time zone.
 */
export const GET = lifeRoute("life:read", async ({ actor, params, searchParams }) => {
  const period = params.period;
  if (typeof period !== "string" || !REVIEW_PERIODS.includes(period as ReviewPeriod)) {
    throw validationError("Period must be weekly, monthly or annual");
  }
  const timeZone = await getUserTimeZone(actor.userId);
  let anchor: Date;
  try {
    anchor = parseAnchor(searchParams.get("date"), timeZone);
  } catch {
    throw validationError("Invalid date");
  }
  const summary = await getPeriodSummary(actor, period as ReviewPeriod, anchor);
  // Learning data needs learning:read, as in the learning API and the life context.
  return actor.canReadLearning ? summary : { ...summary, learning: null };
});
