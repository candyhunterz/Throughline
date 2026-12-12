import { lifeRoute, enumParam, writeResponse } from "@/lib/life/http";
import { idempotencyKeyFromHeaders, parseJsonBody, parsePageParams } from "@/lib/api/validation";
import { REVIEW_PERIODS } from "@/lib/life/constants";
import { getUserTimeZone } from "@/lib/life/common";
import { createReview, listReviews } from "@/lib/life/records";
import { periodBounds } from "@/lib/life/time";
import { reviewCreateSchema } from "@/lib/life/validation";

export const GET = lifeRoute("life:read", ({ actor, searchParams }) =>
  listReviews(actor, { period: enumParam(searchParams, "period", REVIEW_PERIODS) }, parsePageParams(searchParams)),
);

/** Saves a review the person or an agent wrote. periodEnd defaults to the end of the period, in the person's time zone. */
export const POST = lifeRoute("life:reviews", async ({ actor, request }) => {
  const input = await parseJsonBody(request, reviewCreateSchema, { maxBytes: 512 * 1024 });
  const timeZone = await getUserTimeZone(actor.userId);
  const periodEnd = input.periodEnd ?? periodBounds(input.period, input.periodStart, timeZone).end;
  return writeResponse(await createReview(actor, { ...input, periodEnd }, idempotencyKeyFromHeaders(request)));
});
