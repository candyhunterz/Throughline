import { lifeRoute, enumParam, writeResponse } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, optionalDateParam, parsePageParams } from "@/lib/api/validation";
import { REVIEW_PERIODS } from "@/lib/life/constants";
import { createReview, listReviews } from "@/lib/life/records";
import { periodBounds } from "@/lib/life/time";
import { isCalendarDateInput, reviewCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", ({ actor, searchParams }) =>
  listReviews(
    actor,
    {
      period: enumParam(searchParams, "period", REVIEW_PERIODS),
      from: optionalDateParam(searchParams.get("from"), "from"),
      to: optionalDateParam(searchParams.get("to"), "to"),
    },
    parsePageParams(searchParams),
  ),
);

/**
 * Saves a review the person or an agent wrote. periodEnd defaults to the end of the period,
 * in the person's time zone. A calendar periodStart ("2026-12-07", "2026-12", "2026") names
 * a day in the person's time zone and is snapped to the start of that local period; an
 * instant is kept as given.
 */
export const POST = lifeRoute("life:reviews", async ({ request, actor, parseBody, timeZone }) => {
  const input = await parseBody(reviewCreateSchema, { maxBytes: 512 * 1024 });
  const zone = await timeZone();
  const bounds = periodBounds(input.period, input.periodStart, zone);
  const periodStart = isCalendarDateInput(input.periodStart) ? bounds.start : input.periodStart;
  const periodEnd = input.periodEnd ?? bounds.end;
  return writeResponse(
    await createReview(actor, { ...input, periodStart, periodEnd }, idempotencyKeyFromHeaders(request)),
  );
});
